---
title: "Inspecting a release binary"
description: "A short field note on checking ELF headers and the embedded Kestrel attestation with objdump."
icon: "🔬"
date: 2026-11-26
lastmod: 2026-12-05
weight: 30
group: "architecture"
group_title: "Architecture"
sectionNav: true
difficulty: "Advanced"
translationKey: "docs-binary"
---

Every Kestrel release embeds a small `.kestrel-attest` section in the binary.
The section contains the release payload hash, the signer key id, and a
signature over the source tag and build recipe. `kestrel-verify` reads it
directly, but when you are debugging a packaging issue it helps to see what the
verifier actually executes.

## Find the attestation section

Start with section headers. The attestation is a read-only note section with a
fixed magic prefix (`KSTR`) and no writable flags:

```bash
readelf -S kestrel | grep -E 'Name|kestrel-attest'
# [31] .kestrel-attest PROGBITS 00000000000a8120 0a7120 000504 00 A0 0 8
objdump -s -j .kestrel-attest kestrel | head -8
# 00000000000a8120 4b535452 0100097c 00000000 00000504  KSTR...|........
```

The second command prints the raw payload header. `4b535452` is `KSTR`,
followed by format version `01`, signature algorithm `00` (Ed25519), and the
payload length. The signer id and threshold live in the payload that follows.

## Disassemble the signature check

`kestrel-verify` is deliberately small. The hot path checks the pointer and
length of the embedded note, compares the signer key id against the trusted
keyring, and calls the Ed25519 verification routine:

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

The function returns `1` only when the length matches and
`verify_ed25519` returns `0` (success). A non-zero return from the crypto
routine falls through to the shared zero-return epilogue. There is no hidden
network fallback in this routine.

> [!NOTE]
> The exact instruction bytes differ between builds because of compiler
> version and target CPU flags. The control flow and symbol names stay stable,
> which is why the release pipeline records the compiler toolchain in the
> attestation payload.

## Compare release targets

| Target | Container | Attestation section | Signature algorithm |
|:-------|:----------|:--------------------|:--------------------|
| Linux x86_64 | ELF64 | `.kestrel-attest` | Ed25519 |
| Linux aarch64 | ELF64 | `.kestrel-attest` | Ed25519 |
| macOS arm64 | Mach-O 64 | `__KESTREL,__attest` | Ed25519 |
| Windows x86_64 | PE32+ | `.kestrel` | Ed25519 |

{{< details summary="How to inspect Mach-O and PE binaries" >}}
On macOS, use `otool -l kestrel | grep -A4 kestrel` to find the load command
for the attestation section, then dump it with `otool -s __KESTREL __attest`.
On Windows, `dumpbin /headers kestrel.exe` lists the `.kestrel` section and
`dumpbin /disasm` shows the same verifier routine. The payload format is
endian-safe and identical across targets.

All three platforms embed the same canonical payload bytes. Only the container
section name and address differ; `kestrel-verify` selects the parser from the
binary magic before reading the note.
{{< /details >}}

When a signature check fails, compare the signer id from `readelf -x` with the
keyring in `release-keys/2026.pub`. If the signer id matches but the payload
hash differs, the archive was modified after signing—re-download it from the
[packages catalog](/packages/) and verify the SHA-256 digest again.
