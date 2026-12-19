---
title: "Инспекция релизного бинарника"
description: "Короткая инженерная заметка о проверке ELF-заголовков и встроенной аттестации Kestrel через objdump."
icon: "🔬"
date: 2026-11-26
lastmod: 2026-12-05
weight: 30
group: "architecture"
group_title: "Архитектура"
sectionNav: true
difficulty: "Продвинутый"
translationKey: "docs-binary"
---

Каждый релиз Kestrel встраивает в бинарник небольшую секцию
`.kestrel-attest`. Секция содержит хеш payload'а релиза, id ключа подписи и
подпись над исходным тегом и рецептом сборки. `kestrel-verify` читает её
напрямую, но при отладке упаковки полезно увидеть, что именно исполняет
верификатор.

## Найдите секцию аттестации

Начните с заголовков секций. Аттестация — read-only секция-заметка с
фиксированным магическим префиксом (`KSTR`) и без флага записи:

```bash
readelf -S kestrel | grep -E 'Name|kestrel-attest'
# [31] .kestrel-attest PROGBITS 00000000000a8120 0a7120 000504 00 A0 0 8
objdump -s -j .kestrel-attest kestrel | head -8
# 00000000000a8120 4b535452 0100097c 00000000 00000504  KSTR...|........
```

Вторая команда печатает сырой заголовок payload'а. `4b535452` — это `KSTR`,
далее идут версия формата `01`, алгоритм подписи `00` (Ed25519) и длина
payload'а. Id подписанта и порог находятся в следующем payload'е.

## Дизассемблируйте проверку подписи

`kestrel-verify` намеренно небольшой. Горячий путь проверяет указатель и
длину встроенной заметки, сверяет id ключа подписанта с доверенной
keyring'ой и вызывает процедуру проверки Ed25519:

{{< code lang="x86asm" title="objdump -d build/kestrel-verify · verify_attestation" linenos="true" >}}
0000000000001140 <verify_attestation>:
    1140: 55                    push   rbp
    1141: 48 89 e5              mov    rbp,rsp
    1144: 48 8b 47 08           mov    rax,QWORD PTR [rdi+0x8]
    1148: 48 85 c0              test   rax,rax
    114b: 74 1f                 je     116c <verify_attestation+0x2c>
    114d: 48 8b 50 10           mov    rdx,QWORD PTR [rax+0x10]
    1151: 48 39 d6              cmp    rsi,rdx
    1154: 75 16                 jne    116c <verify_attestation+0x2c>
    1156: 48 8b 7f 18           mov    rdi,QWORD PTR [rdi+0x18]
    115a: 48 8b 30              mov    rsi,QWORD PTR [rax]
    115d: e8 ce fe ff ff        call   102f <verify_ed25519>
    1162: 85 c0                 test   eax,eax
    1164: 75 06                 jne    116c <verify_attestation+0x2c>
    1166: b8 01 00 00 00        mov    eax,0x1
    116b: 5d                    pop    rbp
    116c: c3                    ret
{{< /code >}}

Функция возвращает `1` только тогда, когда длина совпала, а `verify_ed25519`
вернул `0` (успех). Ненулевой возврат криптографической функции ведёт в общий
эпилог с нулём. Скрытого сетевого fallback в этой процедуре нет.

> [!NOTE]
> Точные байты инструкций отличаются между сборками из-за версии компилятора
> и флагов целевого CPU. Поток управления и имена символов стабильны, поэтому
> релизный конвейер записывает тулчейн компилятора в payload аттестации.

## Сравнение релизных платформ

| Платформа | Контейнер | Секция аттестации | Алгоритм подписи |
|:----------|:----------|:------------------|:-----------------|
| Linux x86_64 | ELF64 | `.kestrel-attest` | Ed25519 |
| Linux aarch64 | ELF64 | `.kestrel-attest` | Ed25519 |
| macOS arm64 | Mach-O 64 | `__KESTREL,__attest` | Ed25519 |
| Windows x86_64 | PE32+ | `.kestrel` | Ed25519 |

{{< details summary="Как инспектировать Mach-O и PE бинарники" >}}
В macOS используйте `otool -l kestrel | grep -A4 kestrel`, чтобы найти
load command секции аттестации, затем выведите её через
`otool -s __KESTREL __attest`. В Windows `dumpbin /headers kestrel.exe`
покажет секцию `.kestrel`, а `dumpbin /disasm` — ту же процедуру проверки.
Формат payload'а endian-safe и одинаков во всех платформах.

Все три платформы встраивают одинаковые канонические байты payload'а.
Различаются только имя секции контейнера и адрес; `kestrel-verify` выбирает
парсер по magic бинарника перед чтением заметки.
{{< /details >}}

Если проверка подписи не проходит, сравните id подписанта из `readelf -x` с
keyring'ой в `release-keys/2026.pub`. Если id совпадает, а хеш payload'а
отличается, архив был изменён после подписи — скачайте его заново из
[каталога пакетов](/ru/packages/) и снова проверьте SHA-256.
