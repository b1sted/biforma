---
title: "Donations"
subtitle: "Card and crypto buttons with one shared, network-aware modal."
description: "Configure card payments and crypto wallets without hardcoding a provider or an address in the theme."
icon: "💜"
date: 2026-10-22
lastmod: 2026-11-30
weight: 15
group: "Extending the theme"
group_description: "Make the theme match your project"
tags: ["donations", "crypto", "configuration"]
difficulty: "Easy"
---

The donation block is data-driven and disabled by default. The theme contains
no payment provider URL and no wallet address: everything comes from
`data/donations.yaml` (or the legacy single donate URL); without either, no
donation UI is rendered.

This demo site includes that file, so you can try the result right now:

- the block at the bottom of this page shows **Card** and **Crypto** buttons;
- the header, sidebar, and footer donate icons open the full modal with both
  methods, starting on the card tab;
- the **Card** button opens the card panel with the two demo providers, because
  this demo file has more than one card item; a single card link redirects
  straight to the provider instead;
- the **Crypto** button opens the modal locked to crypto, with no card switcher;
- QR codes are generated at build time by Hugo's `images.QR`, so there are no
  third-party QR services and no client-side QR library.

{{< admonition type="warning" title="Replace the demo addresses" >}}
`exampleSite/data/donations.yaml` uses demo addresses. Copy the file to your own
site and replace the EVM, TON, and Solana values before accepting donations.
{{< /admonition >}}

## Full configuration

The demo file contains one shared EVM address for several networks, plus TON and
Solana wallets:

```yaml
# data/donations.yaml
enabled: true

modal:
  title: "Support the author"   # optional
  eyebrow: ""                   # empty hides the uppercase line

qr:
  level: medium
  scale: 16

card:
  url: "https://provider.example/pay"
  title: "Bank card"
  description: "Visa, Mastercard, Apple Pay"
  button: "Open secure checkout"

crypto:
  title: "Cryptocurrency"
  note: "Send funds only on the selected network."
  wallets:
    - id: evm
      label: "EVM"
      address: "0x1111111111111111111111111111111111111111"
      networks:
        - name: "Ethereum"
          short: "ERC20"
          assets: ["ETH", "USDT", "USDC"]
        - name: "Arbitrum"
          short: "Arbitrum One"
          assets: ["ETH", "USDT", "USDC"]
        - name: "Optimism"
          short: "OP Mainnet"
          assets: ["ETH", "USDT", "USDC"]
        - name: "Polygon"
          short: "Polygon PoS"
          assets: ["POL", "USDT", "USDC"]
        - name: "BNB Chain"
          short: "BEP20"
          assets: ["BNB", "USDT", "USDC"]

    - id: ton
      label: "TON"
      assets: ["TON", "USDT"]
      network: "TON"
      address: "UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"
      uri: "ton://transfer/UQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

    - id: solana
      label: "Solana"
      assets: ["SOL", "USDT", "USDC"]
      network: "Solana"
      address: "11111111111111111111111111111111"
      uri: "solana:11111111111111111111111111111111"
```

One wallet entry produces one QR code and one address. Several `networks` share
that address; the modal only changes the network label and the warning. Use a
separate wallet entry when the address is different. Use `network` instead of
`networks` for a single label, as in the TON and Solana examples above.

`assets` can be set on the wallet and overridden on a network. The warning next
to the address is generated from the active network's assets. Keep a shared EVM
address's `networks` list to two or three entries: the QR code and address are
identical on every network, so each extra network only gives the donor one more
chance to choose wrong.

`modal.title` and `modal.eyebrow` override the text at the top of the modal. Set
`eyebrow: ""` to hide the small uppercase line; the title falls back to the
translation when omitted.

`uri` is optional. When present, it is encoded in the QR code (for example
`bitcoin:...`, `ton://transfer/...`, `solana:...`); otherwise the plain address
is encoded. Add `memo` when a network requires a tag:

```yaml
    - id: xrp
      label: "XRP"
      assets: ["XRP"]
      network: "XRP Ledger"
      address: "rExampleAddress..."
      memo: "123456"
```

## Several card providers

Add `items` when more than one payment page should accept cards. Clicking the
article Card button then opens the shared modal on the card panel instead of
redirecting; with one item the button stays a direct link.

```yaml
enabled: true

card:
  title: "Bank card"
  description: "Choose a payment provider"
  button: "Continue to payment"   # default for every item
  items:
    - title: "CloudTips"
      description: "Visa, Mastercard, MIR"
      url: "https://provider-a.example/pay"
    - title: "Boosty"
      description: "Card payments via Boosty"
      url: "https://provider-b.example/pay"
      button: "Open Boosty"       # optional per-item override

crypto:
  enabled: false
```

`items` can also be a list of URL strings. Use `urls:` inside `card` or make
the card value itself a list; the title then falls back to the link's host.
`card.url` remains a one-item shortcut.

## Card only

Leave one card URL and disable crypto. The theme then skips the modal entirely
and every donate link goes straight to the payment page:

```yaml
enabled: true

card:
  url: "https://provider.example/pay"

crypto:
  enabled: false
```

In this mode `params.donateButtonText` is used as the card button label, so the
old single-button setup keeps working. If you configure several card items
instead, the modal is rendered and the donate buttons open the card panel; only
the single-link setup is a direct redirect.

## Crypto only

Clear `card.url`. The card method disappears, the article block shows only the
crypto button, and the header/sidebar/footer links open the modal on the crypto
tab:

```yaml
enabled: true

card:
  url: ""

crypto:
  wallets:
    # your EVM, TON, Solana entries
```

When the data file exists it is authoritative. You do not need to remove
`params.externalLinks.donateUrl`; it is only a fallback for sites without
`data/donations.yaml`.

## Disable donations

Donations are already off when no `data/donations.yaml` (and no legacy donate
URL) exists. Use `enabled: false` in the data file to hide the article block and
the automatic donate links while keeping the configuration around.
If you use a manual donate entry in `menus.header`, add
`params.donation = true` so it follows the data file and disappears when
donations are disabled:

```toml
[[menus.header]]
  identifier = "donate"
  name = "Donate"
  url = "https://provider.example/pay"
  weight = 30
  [menus.header.params]
    donation = true
```

## QR settings

`qr.level` accepts `low`, `medium`, `quartile`, or `high`. `qr.scale` is the
number of image pixels per QR module. The defaults (`medium`, `16`) keep the
code sharp on high-DPI screens; increase the scale further for print.
