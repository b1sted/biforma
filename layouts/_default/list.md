{{- /*
 * Plain Markdown representation of a section/list page.
 *
 * Uses the section's raw author Markdown body (no HTML shell) followed by a
 * compact index of its visible child pages that have a Markdown output.
 */ -}}
{{- $meta := slice -}}
{{- $meta = $meta | append (printf "- URL: %s" .Permalink) -}}
{{- if not .Date.IsZero -}}
    {{- $meta = $meta | append (printf "- Date: %s" (.Date.Format "2006-01-02")) -}}
{{- end -}}
{{- if not .Lastmod.IsZero -}}
    {{- $meta = $meta | append (printf "- Lastmod: %s" (.Lastmod.Format "2006-01-02")) -}}
{{- end -}}
{{- with .Description -}}
    {{- $meta = $meta | append (printf "- Description: %s" (. | plainify | replaceRE `\s+` " " | strings.TrimSpace)) -}}
{{- end -}}
{{- $out := printf "# %s" .Title -}}
{{- $out = printf "%s\n\n%s" $out (delimit $meta "\n") -}}
{{- $body := .RawContent | replaceRE `^\n+` "" | replaceRE `\s+$` "" -}}
{{- with $body -}}
    {{- $out = printf "%s\n\n---\n\n%s" $out . -}}
{{- end -}}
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
{{- with $items -}}
    {{- $lines := slice -}}
    {{- range . -}}
        {{- $line := printf "- [%s](%s)" .Title .URL -}}
        {{- with .Description -}}
            {{- $line = printf "%s: %s" $line . -}}
        {{- end -}}
        {{- $lines = $lines | append $line -}}
    {{- end -}}
    {{- $out = printf "%s\n\n## Pages\n\n%s" $out (delimit $lines "\n") -}}
{{- end -}}
{{- printf "%s\n" $out | safeHTML -}}
