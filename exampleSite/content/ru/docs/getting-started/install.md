---
title: "Установка Kestrel"
description: "Установите CLI, закрепите первый тулчейн и материализуйте воспроизводимое окружение."
icon: "🚀"
date: 2026-12-10
lastmod: 2026-12-10
weight: 10
group: "getting-started"
group_title: "Начало работы"
sectionNav: true
difficulty: "Базовый"
translationKey: "docs-install"
---

Kestrel поставляется одним статическим бинарником без runtime-зависимостей.
Установщик скачивает архив для вашей платформы, проверяет контрольную сумму и
аттестацию и записывает `kestrel` в `~/.local/bin`.

## Выберите способ установки

{{< tabs tabs="Linux и macOS,Windows,Из исходников" >}}
```bash
curl -fsSL https://get.kestrel.dev/install.sh | sh
kestrel --version
# kestrel 2.4.1 (x86_64-unknown-linux-gnu)
```

<!-- tab -->

```powershell
irm https://get.kestrel.dev/install.ps1 | iex
kestrel --version
# kestrel 2.4.1 (x86_64-pc-windows-msvc)
```

<!-- tab -->

```bash
git clone https://github.com/kestrel-pm/kestrel.git
cd kestrel
cargo build --release --locked
install -m 0755 target/release/kestrel ~/.local/bin/kestrel
```
{{< /tabs >}}

Установщик не перезаписывает существующий бинарник без флага `--force`. Чтобы
закрепить конкретный релиз, добавьте `--version 2.4.1`. Скачанные архивы
кэшируются в `~/.cache/kestrel/install`, поэтому повторные установки на
CI-раннере могут переиспользовать их.

> [!WARNING]
> Убедитесь, что `~/.local/bin` есть в `PATH`, прежде чем запускать `kestrel`
> в новой оболочке. Установщик печатает готовую строку для bash, zsh, fish и
> PowerShell.

## Создайте первое окружение

Перейдите в каталог проекта и дайте `kestrel init` создать манифест.
Сгенерированный файл закрепляет тулчейн языка и разделяет runtime- и
dev-зависимости.

```bash
mkdir demo-app && cd demo-app
kestrel init --name demo-app
```

```toml
# kestrel.toml
[project]
name = "demo-app"
channel = "stable"

[toolchains.python]
version = "3.12.7"

[dependencies]
httpx = "^0.28"

[dependencies.dev]
pytest = "^8.3"
```

Запустите резолвер и материализуйте окружение:

```bash
kestrel install
# Resolving 148 packages in 0.42s
# Fetched 12 artifacts · 18.4 MB from cache
# Environment ready in ./kestrel-env

kestrel run -- python -c "import httpx; print(httpx.__version__)"
# 0.28.1
```

`kestrel install` создаёт `kestrel.lock` при первом запуске и переиспользует
его при следующих. Коммитьте оба файла: `kestrel.toml` — вход, который вы
редактируете, а `kestrel.lock` — точный план, который воспроизведут коллеги и CI.

## Проверьте установленное

Перед созданием ссылок окружения убедитесь, что каждый артефакт соответствует
digest из lockfile и релизной аттестации:

```bash
kestrel verify --lockfile kestrel.lock
kestrel store status
```

Первая команда проверяет локальное хранилище по lockfile и сообщает о
недостающих или изменённых объектах. Вторая печатает размер хранилища,
попадания в кэш и число окружений, ссылающихся на каждый хеш.

> [!TIP]
> На одноразовом CI-раннере `kestrel install --lockfile-only` решает задачу и
> записывает lockfile без загрузки артефактов. Используйте этот шаг в задачах,
> которым нужно только проверить изменения манифеста в pull request.

{{< admonition type="tip" title="Автодополнение для оболочки" >}}
Выполните `kestrel completions bash > ~/.local/share/bash-completion/completions/kestrel`
(или укажите `zsh`, `fish`, `powershell`), чтобы добавить автодополнение команд и флагов.
{{< /admonition >}}

## Что дальше

- Узнайте, как [резолвер](/ru/docs/architecture/resolver/) превращает
  ограничения в детерминированный план.
- Скачайте [подписанный релиз](/ru/packages/), если устанавливаете Kestrel на
  машины без доступа к установочному скрипту.
- Загляните в [устройство бинарника](/ru/docs/architecture/binary-inspection/),
  если отлаживаете аттестации или собираете пакет для Linux-дистрибутива.
