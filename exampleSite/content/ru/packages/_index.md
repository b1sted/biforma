---
title: "Пакеты"
description: "Подписанные релизы Kestrel, контрольные суммы и официальные плагины."
icon: "📦"
date: 2026-12-10
lastmod: 2026-12-10
weight: 30
layout: "listing"
listing_data: "listings_ru"
listing_key: "/packages/"
listing_path: "/packages/"
translationKey: "packages"
---

Каждый релиз Kestrel собирается из отмеченного тегом коммита и публикуется с
контрольной суммой SHA-256 и встроенной аттестацией. Скачайте архив для своей
платформы и проверьте его через `kestrel-verify` перед добавлением бинарника в
`PATH` или зеркалированием во внутренний реестр.

```bash
curl -fLO https://github.com/kestrel-pm/kestrel/releases/download/v2.4.1/kestrel-v2.4.1-x86_64-unknown-linux-gnu.tar.gz
kestrel-verify artifact kestrel-v2.4.1-x86_64-unknown-linux-gnu.tar.gz
kestrel-verify checksums kestrel-v2.4.1-sha256sums.txt
```

В каталоге `plugins/` лежат версионированные архивы `.kpkg`, поддерживаемые
командой Kestrel. Каждый плагин указывает совместимую ветку Kestrel в своём
манифесте и подписан тем же релизным ключом, что и CLI.

> [!NOTE]
> В таблице SHA-256 сокращён для читаемости. Наведите курсор на хеш, чтобы
> увидеть полное значение, или скачайте файл `sha256sums.txt` со всеми
> артефактами этого релиза.

Релизные артефакты неизменяемы. После выхода патча прежние файлы остаются
доступны по своим версионированным URL, чтобы существующие lockfile
продолжали разрешаться. Формат встроенной секции `.kestrel-attest` описан в
[инспекции бинарников](/ru/docs/architecture/binary-inspection/).
