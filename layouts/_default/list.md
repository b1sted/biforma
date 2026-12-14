{{- /*
 * Plain Markdown representation of a section/list page.
 *
 * Uses the section's raw author Markdown body (no HTML shell) followed by a
 * compact index of its visible child pages that have a Markdown output.
 */ -}}
# {{ .Title }}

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

{{- with .RawContent }}

{{ . | replaceRE `^\n+` "" | safeHTML }}
{{- end }}

{{- $items := slice -}}
{{- range .RegularPagesRecursive -}}
    {{- $page := . -}}
    {{- $md := $page.OutputFormats.Get "Markdown" -}}
    {{- if and $md (not (partial "is-llms-hidden.html" $page)) -}}
        {{- $description := $page.Description -}}
        {{- if not $description -}}
            {{- $description = $page.Summary | plainify | truncate 180 -}}
        {{- end -}}
        {{- $description = $description | plainify | replaceRE `\s+` " " | strings.TrimSpace -}}
        {{- $items = $items | append (dict "Title" $page.Title "URL" $md.Permalink "Description" $description) -}}
    {{- end -}}
{{- end -}}
{{- with $items }}

## Pages

{{- range . }}
- [{{ .Title }}]({{ .URL }}){{ with .Description }}: {{ . }}{{ end }}
{{- end }}
{{- end }}
