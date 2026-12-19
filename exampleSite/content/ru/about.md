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
projects:
  title: "Связанные подпроекты"
  filter:
    field: "research"
    badge: "Исследование"
    icon: "search"
    show: "Показать исследования"
    hide: "Скрыть исследования"
    showTitle: "Показать исследовательские проекты"
    hideTitle: "Скрыть исследовательские проекты"
  items:
    - name: "kestrel-resolver"
      icon: "🧭"
      description: >-
        Солвер версий на основе PubGrub и писатель lockfile v3, опубликованный
        как отдельный crate для инструментов, которым нужны те же объяснения
        конфликтов.
      tech: "Rust • Cargo"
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
      tech: "Rust • ELF / Mach-O / PE"
      links:
        - text: "GitHub"
          icon: "github"
          url: "https://github.com/kestrel-pm/kestrel-verify"
        - text: "Гайд по инспекции"
          icon: "file"
          url: "/ru/docs/architecture/binary-inspection/"
    - name: "Заметки о верификации резолвера"
      icon: "📐"
      description: >-
        Формализованные инварианты и бенчмарки property-тестов для пересечения
        множеств версий и возвратов в резолвере Kestrel.
      tech: "Rust • Property testing"
      research: true
      links:
        - text: "Читать конспект"
          icon: "external"
          url: "https://github.com/kestrel-pm/resolver-notes"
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
