# Brand icons

Empty on purpose. The glass kit references a few monochrome brand marks here
(`x_w.svg`, `github_w.svg`, `reddit_w.svg`, `rss_w.svg`).

Fetch them from [Simple Icons](https://simpleicons.org), which publishes them
under CC0, and save each one white-filled as `<slug>_w.svg`:

```bash
cd tools/remotion/public/logos/si
for s in x github reddit rss; do
  curl -s "https://cdn.simpleicons.org/$s/white" -o "${s}_w.svg"
done
```

They are not committed because a brand mark belongs to its owner, CC0 icon
set or not, and because which ones you need depends on your video.
