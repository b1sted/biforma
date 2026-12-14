---
title: "Плагины"
description: "Официальные плагины Kestrel для реестров, экспорта SBOM и мостов к Nix."
icon: "🧩"
date: 2026-11-28
lastmod: 2026-11-28
weight: 31
layout: "listing"
listing_data: "listings_ru"
listing_key: "/packages/plugins/"
listing_path: "/packages/plugins/"
translationKey: "packages-plugins"
---

Плагины расширяют Kestrel дополнительными реестрами, экспортёрами и
backend'ами окружений, не меняя ядро CLI. Плагин — это архив `.kpkg` с
подписанным манифестом; он разрешается и проверяется как обычный пакет и
загружается только командами, запрашивающими его возможность.

Каждый релиз ниже рассчитан на определённую ветку Kestrel. Перед фиксацией
версии проверьте строку совместимости в манифесте плагина:

```toml
[plugin]
name = "kestrel-plugin-sbom"
version = "0.4.0"
requires-kestrel = ">=2.4, <3"
entrypoint = "sbom"
```

Плагины устанавливаются в то же content-addressed хранилище, что и обычные
пакеты. Удаление плагина из `kestrel.toml` не удаляет закэшированный архив,
пока не запущен `kestrel store gc`, поэтому переключение веток остаётся
быстрым и обратимым.
