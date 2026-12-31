---
title: "Как устроен резолвер зависимостей"
description: "Как Kestrel превращает ограничения версий в детерминированный план lockfile v3."
icon: "🧭"
date: 2026-12-02
lastmod: 2026-12-09
weight: 20
group: "architecture"
group_title: "Архитектура"
sectionNav: true
math: true
mermaid: true
difficulty: "Продвинутый"
sources:
  - id: pubgrub
    author: "Natalie Weizenbaum et al."
    title: "PubGrub: Version solving"
    publisher: "Dart team"
    year: 2019
    url: "https://github.com/dart-lang/pub/blob/master/doc/solver.md"
  - id: cargo-resolver
    author: "The Cargo Team"
    title: "Cargo Reference: Resolver"
    publisher: "Rust Project"
    year: 2026
    url: "https://doc.rust-lang.org/cargo/reference/resolver.html"
  - id: slsa
    author: "OpenSSF"
    title: "SLSA specification v1.0"
    publisher: "OpenSSF"
    year: 2024
    url: "https://slsa.dev/spec/v1.0/"
translationKey: "docs-resolver"
---

Kestrel решает ограничения версий пакетов солвером в стиле
{{< define term="PubGrub" >}}инкрементальный алгоритм решения версий, который запоминает конфликтные условия и выдаёт понятные объяснения{{< /define >}}{{< cite "pubgrub" >}}.
Резолвер читает `kestrel.toml`, обращается к закреплённому снимку индекса и
записывает полный план в `kestrel.lock`. Ничто в плане не зависит от
установленных пакетов или часов машины.[^1]

## Конвейер решения

Конвейер намеренно небольшой: снимки индекса неизменяемы, требования
превращаются в множества версий, а солвер возвращает либо план, либо
объяснение первого конфликта.

{{< mermaid caption="От манифеста и lockfile к проверенному content-addressed плану." >}}
flowchart LR
    M[kestrel.toml] --> R[Requirement builder]
    L[kestrel.lock] --> R
    I[Snapshot индекса] --> S[PubGrub solver]
    R --> S
    S -->|decision| P[Resolution plan]
    S -->|conflict| E[Explanation tree]
    P --> H[Content hashes]
    H --> L3[kestrel.lock v3]
{{< /mermaid >}}

Требование — это имя пакета плюс диапазон версий. Для кандидата $v$ множество
совместимых версий равно пересечению диапазонов, запрошенных его зависимыми:

{{< equation label="version-set" >}}
C(v) = \bigcap_{(d, r) \in D(v)} \left\{ u \in V_{\text{index}} : u \models r \right\}
{{< /equation >}}

{{< where >}}
$v$ :: рассматриваемая версия-кандидат
$D(v)$ :: прямые зависимости, объявленные в $v$
$r$ :: требование к версии от зависимого пакета
$V_{\text{index}}$ :: версии из закреплённого снимка индекса
{{< /where >}}

Солвер выбирает наибольшую версию из пересечения, записывает решение и
распространяет его зависимости. Если пересечение пусто, он откатывается к
последнему решению, ответственному за конфликт, и запоминает выученное
условие. Формула {{< eqref "version-set" >}} — базовая проверка совместимости;
основная работа — отслеживать, какое решение добавило каждый элемент.

{{< define term="Content-addressed хранилище" mode="modal" >}}
**Content-addressed хранилище** хранит каждый артефакт под digest его
содержимого, а не под именем пакета.{{< cite "slsa" >}}[^store]

- Две версии с одинаковым содержимым делят один blob.
- `kestrel.lock` ссылается на артефакты по digest, поэтому зеркало не может
  подменить байты под тем же именем файла.
- Окружения содержат ссылки на хранилище; удаление окружения не меняет
  хранилище до запуска сборки мусора.

{{< tabs tabs="Хранилище,Сборка мусора" >}}
Хранилище держит blob-объекты по ключу digest.
<!-- tab -->
Сборка мусора удаляет неиспользуемые blob-объекты.
{{< /tabs >}}

| Свойство | Значение |
|----------|----------|
| Ключ | SHA-256 digest |
| Значение | Байты артефакта |

{{< mermaid caption="Поиск в хранилище по digest" >}}
flowchart LR
    A[Артефакт] --> B[Хеш содержимого]
    B --> C[Хранилище с адресацией по содержимому]
{{< /mermaid >}}

![Схема content-addressed хранилища](/images/packages-preview.webp)

[^store]: Локальное примечание, разрешённое внутри модального окна.
{{< /define >}} получает артефакты только после совпадения digest с планом.
Детерминизм обеспечивается сортировкой пакетов по имени и версии и записью
рёбер зависимостей в каноническом порядке.

> [!IMPORTANT]
> Решение всегда использует неизменяемый снимок индекса, записанный в
> манифесте или lockfile. Обновление `channel` или `kestrel update` выбирает
> новый снимок явно; обычная установка не дрейфует.

## Стоимость инкрементального решения

Для графа из $n$ пакетов со средней степенью зависимостей $k$ быстрый путь
обходит каждый пакет один раз и сортирует диапазоны кандидатов за
$O(n \log n + nk)$. Возвраты добавляют работу только при пересечении
несовместимых диапазонов; выученные условия не дают солверу повторно
натыкаться на тот же конфликт.

```rust
// Упрощённый шаг проверки из crates/resolver/src/lib.rs
fn accept(candidate: &Candidate, constraints: &[Range]) -> bool {
    constraints.iter().all(|range| range.contains(&candidate.version))
}
```

На практике холодное решение рабочего пространства из 150 пакетов занимает
меньше половины секунды на ноутбуке, а тёплое решение с неизменённым
lockfile сводится к одной проверке хеша. Резолвер использует предыдущий план
как порядок предпочтений, поэтому diff lockfile остаётся минимальным при
изменении зависимости{{< cite "cargo-resolver" >}}.

## Lockfile v2 и v3

Lockfile v2 хранил имена пакетов и разрешённые версии, но не включал хеши
хранилища в граф. Lockfile v3 записывает ссылки на digest, нормализованные
рёбра зависимостей и снимок индекса, поэтому проверка не требует обращения к
реестру.

{{< compare copy="true" >}}
  {{< compare-left title="kestrel.lock v2" lang="toml" >}}
lock-version = 2

[[package]]
name = "httpx"
version = "0.27.2"
dependencies = ["anyio 4.6.2"]
  {{< /compare-left >}}

  {{< compare-right title="kestrel.lock v3" lang="toml" >}}
lock-version = 3
index-snapshot = "2026-12-01"

[[package]]
name = "httpx"
version = "0.28.1"
store = "sha256:7e1c9b4a..."
dependencies = ["anyio@4.7.0"]
  {{< /compare-right >}}
{{< /compare >}}

{{< compare >}}
  {{< compare-left title="Было" >}}
Ограничения версий брались из установленного графа{{< cite "cargo-resolver" >}} и закреплялись сноской[^compare-note].
  {{< /compare-left >}}

  {{< compare-right title="Стало" >}}
Ограничения версий решаются по неизменяемому снимку индекса и записываются через digest.
  {{< /compare-right >}}
{{< /compare >}}

Миграция автоматическая: `kestrel install` обнаруживает v2 lockfile, решает
задачу по закреплённому снимку и переписывает файл в v3. Поскольку каждый
артефакт проверяется при загрузке, обновление также создаёт журнал
аттестаций, который можно проверить стандартными supply-chain
инструментами{{< cite "slsa" >}}.

[^1]: Снимки индекса — это архивы с адресацией по содержимому; в [руководстве по публикации](/ru/guides/publishing-and-ai/) описано, как они подписываются и зеркалируются.
[^compare-note]: Панели сравнения поддерживают Markdown-сноски и цитаты наравне с остальной страницей.
