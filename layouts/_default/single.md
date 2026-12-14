{{- /*
 * Plain Markdown representation of a regular page.
 *
 * The body is .RawContent so the output stays free of the site's HTML shell,
 * navigation and widgets. This is the file linked by <link rel="alternate"> and
 * by /llms.txt.
 */ -}}
# {{ .Title }}

{{- with .Params.subtitle }}
> {{ . }}
{{- end }}

- URL: {{ .Permalink }}
{{- if not .Date.IsZero }}
- Date: {{ .Date.Format "2006-01-02" }}
{{- end }}
{{- if not .Lastmod.IsZero }}
- Lastmod: {{ .Lastmod.Format "2006-01-02" }}
{{- end }}
{{- with .Description }}
- Description: {{ . | plainify | replaceRE `\s+` " " | strings.TrimSpace }}
{{- end }}

---

{{ .RawContent | replaceRE `^\n+` "" | safeHTML }}
