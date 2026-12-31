---
title: "О проекте Kestrel"
description: "Кто поддерживает Kestrel, связанные подпроекты, финансирование и лицензирование."
type: "about"
layout: "about"
translationKey: "about"
icon: "🪶"
date: 2026-09-01
lastmod: 2026-12-10
weight: 90
profile:
  name: "Команда Kestrel"
  avatar: "🪶"
  role: "Пакетный менеджер и сборщик окружений"
social:
  - name: "GitHub"
    icon: "github"
    url: "https://github.com/kestrel-pm"
    label: "github.com/kestrel-pm"
    weight: 10
  - name: "Пакеты"
    icon: "packages"
    url: "https://github.com/kestrel-pm/kestrel/packages"
    label: "Релизные пакеты"
    weight: 20
  - name: "Telegram"
    icon: "telegram"
    url: "https://t.me/kestrel_pm"
    label: "@kestrel_pm"
    weight: 30
  - name: "Почта"
    icon: "mail"
    url: "#"
    label: "hello@kestrel.dev"
    data_email: "aGVsbG9Aa2VzdHJlbC5kZXY="
    weight: 40
bio:
  title: "Небольшая команда, которая делает тулчейны предсказуемыми"
  text: >-
    Kestrel поддерживает небольшая группа системных инженеров и инженеров
    инструментов, которые провели слишком много вечеров за отладкой окружений
    «работает на моей машине». Ядро CLI написано на Rust, резолвер вынесен в
    отдельный crate, а каждый релиз воспроизводимо собирается из отмеченного
    тегом коммита. Мы выбираем читаемые lockfile, явную проверку и возможности,
    работающие без демона.
tech_stack: ["Rust", "TOML", "Ed25519", "GitHub Actions", "Linux ELF", "WebAssembly"]
tabs:
  title: "Kestrel на GitHub"
  description: "Репозитории команды, а также заметные issues, pull requests и уязвимости из последних релизов."
  items:
    - id: "repositories"
      title: "Репозитории"
      icon: "github"
      filter:
        field: "research"
        badge: "Исследование"
        icon: "search"
        show: "Показать исследования"
        hide: "Скрыть исследования"
        showTitle: "Показать исследовательские репозитории"
        hideTitle: "Скрыть исследовательские репозитории"
      items:
        - name: "kestrel"
          icon: "📦"
          description: "Ядро CLI, формат манифеста и lockfile, а также content-addressed хранилище."
          meta: "Rust • CLI"
          badge: "Ядро"
          badge_icon: "check"
          links:
            - text: "GitHub"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel"
            - text: "Пакеты"
              icon: "packages"
              url: "https://github.com/kestrel-pm/kestrel/packages"
        - name: "kestrel-resolver"
          icon: "🧭"
          description: >-
            Солвер версий на основе PubGrub и писатель lockfile v3, опубликованный
            как отдельный crate для инструментов, которым нужны те же объяснения
            конфликтов.
          meta: "Rust • Cargo"
          badge: "Подпроект"
          badge_icon: "check"
          links:
            - text: "GitHub"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel-resolver"
            - text: "Заметки об архитектуре"
              icon: "file"
              url: "/ru/docs/architecture/resolver/"
        - name: "kestrel-verify"
          icon: "🔐"
          description: >-
            Офлайн-верификатор релизных архивов и встроенных аттестаций бинарников.
            Без резолвера, клиента реестра и загрузчика плагинов.
          meta: "Rust • ELF / Mach-O / PE"
          badge: "Подпроект"
          badge_icon: "check"
          links:
            - text: "GitHub"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel-verify"
            - text: "Гайд по инспекции"
              icon: "file"
              url: "/ru/docs/architecture/binary-inspection/"
        - name: "resolver-notes"
          icon: "📐"
          description: >-
            Формализованные инварианты и бенчмарки property-тестов для пересечения
            множеств версий и возвратов в резолвере Kestrel.
          meta: "Rust • Property testing"
          research: true
          links:
            - text: "Читать конспект"
              icon: "external"
              url: "https://github.com/kestrel-pm/resolver-notes"
    - id: "issues"
      title: "Issues"
      icon: "tag"
      sort: "status"
      items:
        - name: "Объяснение конфликтов версий"
          icon: "search"
          state: "closed"
          description: "Разобрал отчёт о конфликте резолвера, написал property-тесты для возврата и описал итоговый формат ошибки в руководстве по lockfile."
          meta: "kestrel #412 • 2026"
          badge: "Решено"
          badge_icon: "check"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/412"
        - name: "Ускорить восстановление кеша в CI"
          icon: "clock"
          state: "closed"
          description: "Исследовал медленный экспорт хранилища, предложил инкрементальный экспорт и согласовал исправление с мейнтейнерами релизной автоматизации."
          meta: "kestrel #398 • 2026"
          badge: "Выполнено"
          badge_icon: "check"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/398"
        - name: "Экспорт кеша растёт без ограничений"
          icon: "clock"
          state: "open"
          description: "Экспорт хранилища накапливает неиспользуемые записи до полной сборки мусора; для CI-кешей проектируется инкрементальная очистка."
          meta: "kestrel #436 • 2026"
          badge: "Открыто"
          badge_icon: "clock"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/436"
    - id: "pull-requests"
      title: "Pull requests"
      icon: "list"
      sort: "status"
      items:
        - name: "Строгая проверка схемы lockfile v3"
          icon: "file"
          state: "merged"
          description: "Добавил строгую проверку схемы перед материализацией хранилища, включая фикстуры с дублирующимися ключами и отсутствующими хешами."
          meta: "kestrel #421 • +312 −48"
          badge: "Принято"
          badge_icon: "check"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/421"
        - name: "Проверка встроенных аттестаций релиза"
          icon: "file"
          state: "merged"
          description: "Расширил kestrel-verify проверкой ELF-, Mach-O- и PE-бинарников и добавил в CI smoke-тесты воспроизводимой сборки."
          meta: "kestrel-verify #57 • +186 −22"
          badge: "Принято"
          badge_icon: "check"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel-verify/pull/57"
        - name: "Инкрементальный экспорт хранилища"
          icon: "file"
          state: "open"
          description: "Добавляет инкрементальный экспорт хранилища, чтобы CI-раннеры обновляли кешированные content-addressed планы без пересборки полного снимка."
          meta: "kestrel #439 • +428 −96"
          badge: "Открыто"
          badge_icon: "clock"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/439"
        - name: "Уменьшить ABI плагинов"
          icon: "file"
          state: "open"
          description: "Убирает устаревшие хостовые callback-и из ABI плагинов и документирует сокращённую поверхность для экспортёров пакетов и зеркал."
          meta: "kestrel #441 • +164 −212"
          badge: "Открыто"
          badge_icon: "clock"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/441"
        - name: "Заменить резолвер SAT-солвером"
          icon: "file"
          state: "closed"
          reason: "Отклонено в пользу резолвера на PubGrub"
          description: "Предлагал общее SAT-кодирование разрешения зависимостей; закрыто после выбора PubGrub ради более понятных объяснений конфликтов."
          meta: "kestrel #287 • +940 −120"
          badge: "Закрыто"
          badge_icon: "caution"
          links:
            - text: "Pull request"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/pull/287"
    - id: "vulnerabilities"
      title: "Уязвимости"
      icon: "shield"
      sort: "severity"
      items:
        - name: "Подмена кеша через символические ссылки в хранилище"
          icon: "bug"
          severity: "critical"
          state: "fixed"
          affected: "kestrel < 2.4.1"
          fixed: "2.4.1"
          description: "Специально собранный lockfile мог направить запись кеша по произвольному пути и подменить проверенное содержимое архива."
          meta: "GHSA-7q2v-kestrel-cache • 2026"
          links:
            - text: "Рекомендация"
              icon: "shield-check"
              url: "https://github.com/kestrel-pm/kestrel/security/advisories/GHSA-7q2v"
        - name: "Неподписанные callback-и в ABI плагинов"
          icon: "bug"
          severity: "high"
          state: "open"
          affected: "kestrel-verify <= 0.9.2"
          description: "Хостовые callback-и из ABI плагинов загружаются до проверки манифеста подписей."
          meta: "GHSA-3m8x-kestrel-abi • 2026"
          links:
            - text: "Рекомендация"
              icon: "shield-alert"
              url: "https://github.com/kestrel-pm/kestrel-verify/security/advisories/GHSA-3m8x"
        - name: "Отказ в обслуживании при разборе манифеста"
          icon: "bug"
          severity: "medium"
          state: "fixed"
          affected: "kestrel-manifest < 1.6.0"
          fixed: "1.6.0"
          description: "Глубокая вложенность таблиц зависимостей могла переполнить стек парсера при чтении манифеста."
          meta: "GHSA-9f4k-kestrel-manifest • 2026"
          links:
            - text: "Рекомендация"
              icon: "shield-check"
              url: "https://github.com/kestrel-pm/kestrel/security/advisories/GHSA-9f4k"
        - name: "Предсказуемые имена временных каталогов"
          icon: "bug"
          severity: "low"
          state: "fixed"
          affected: "kestrel < 2.3.0"
          fixed: "2.3.0"
          description: "Временные каталоги распаковки использовали суффикс на основе времени вместо случайных байтов."
          meta: "kestrel #341 • 2026"
          links:
            - text: "Issue"
              icon: "github"
              url: "https://github.com/kestrel-pm/kestrel/issues/341"
---

Kestrel начинался как внутренний инструмент для закрепления Python- и
Node-тулчейнов в одном репозитории. Первая версия заменила груду shell-скриптов
манифестом, lockfile и content-addressed хранилищем; резолвер и верификатор
релизов выделили в отдельные проекты, когда другие команды попросили
переиспользовать их.

Сегодня проект выпускает стабильные релизы для Linux, macOS и Windows с
подписанными архивами и воспроизводимыми сборками. Публичный roadmap
сосредоточен на инкрементальном экспорте хранилища для CI и более компактном
ABI плагинов. Дизайн-обсуждения идут открыто на GitHub, а release notes
публикуются в [блоге](/ru/blog/).

## Поддержка проекта

Kestrel — свободное ПО без коммерческой редакции. Работа финансируется
индивидуальными спонсорами и небольшими инфраструктурными грантами. Кнопки с
сердцем в шапке и подвале открывают диалог пожертвований с платёжными
провайдерами и криптокошельками.

## Лицензирование

CLI, резолвер и верификатор распространяются под **Apache License 2.0**.
Документация и статьи блога публикуются под **CC BY-SA 4.0**, а небольшие
сниппеты кода в документации доступны под **MIT License**. Откройте ссылки на
лицензии в подвале, чтобы прочитать сводку разрешений и полный текст каждой
лицензии.
