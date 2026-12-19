{{- /*
 * Plain Markdown representation of a regular page.
 *
 * The body is .RawContent so the output stays free of the site's HTML shell,
 * navigation and widgets. This is the file linked by <link rel="alternate"> and
 * by /llms.txt.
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
{{- with .Params.subtitle -}}
    {{- $out = printf "%s\n\n> %s" $out . -}}
{{- end -}}
{{- $out = printf "%s\n\n%s" $out (delimit $meta "\n") -}}
{{- $body := .RawContent | replaceRE `^\n+` "" | replaceRE `\s+$` "" -}}
{{- with $body -}}
    {{- $out = printf "%s\n\n---\n\n%s" $out . -}}
{{- end -}}
{{- printf "%s\n" $out | safeHTML -}}
