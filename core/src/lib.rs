use serde_json::{Value, json};
use unicode_segmentation::UnicodeSegmentation;

fn paginate(source: &str, markdown: bool) -> Vec<Value> {
    let mut pages = vec![];
    let mut title = String::new();
    let mut body = Vec::new();
    let mut rows = 0;
    let flush = |pages: &mut Vec<Value>, title: &mut String, body: &mut Vec<String>| {
        if !title.is_empty() || !body.is_empty() {
            pages.push(json!({"title": title, "body": body.join("\n")}));
            body.clear();
            title.clear();
        }
    };
    for raw in source.split(['\n', '\x0c']) {
        let line = raw.trim();
        if line.is_empty() {
            continue;
        }
        let heading = markdown && (line.starts_with("# ") || line.starts_with("## "));
        if heading || line == "---" {
            flush(&mut pages, &mut title, &mut body);
            rows = 0;
            if !heading {
                continue;
            }
        }
        let mut text = line.to_string();
        if markdown {
            text = line
                .strip_prefix("### ")
                .or_else(|| line.strip_prefix("## "))
                .or_else(|| line.strip_prefix("# "))
                .unwrap_or(line)
                .replace("**", "")
                .replace("__", "");
            if text.starts_with("- ") || text.starts_with("* ") {
                text.replace_range(0..1, "•");
            }
        }
        let glyphs: Vec<_> = text.graphemes(true).collect();
        if title.is_empty() && rows == 0 && glyphs.len() <= 84 {
            title = text;
            continue;
        }
        let mut start = 0;
        while start < glyphs.len() {
            let mut end = (start + 310).min(glyphs.len());
            if end < glyphs.len()
                && let Some(space) = glyphs[start + 230..end].iter().rposition(|c| *c == " ")
            {
                end = start + 231 + space;
            }
            let cost = (end - start).div_ceil(52);
            if rows + cost > 6 {
                flush(&mut pages, &mut title, &mut body);
                rows = 0;
            }
            body.push(glyphs[start..end].concat());
            rows += cost;
            start = end;
        }
        if pages.len() > 120 {
            break;
        }
    }
    flush(&mut pages, &mut title, &mut body);
    pages
}

// One synchronous browser call owns the buffer until the next allocation.
#[cfg(target_arch = "wasm32")]
mod wasm {
    use std::cell::RefCell;
    thread_local! { static BUFFER: RefCell<Vec<u8>> = const { RefCell::new(Vec::new()) }; }

    #[unsafe(no_mangle)]
    pub extern "C" fn reserve(len: usize) -> *mut u8 {
        BUFFER.with_borrow_mut(|buf| {
            buf.resize(len, 0);
            buf.as_mut_ptr()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn convert(markdown: bool) -> usize {
        BUFFER.with_borrow_mut(|buf| {
            let source = std::str::from_utf8(buf).unwrap_or_default();
            *buf = serde_json::to_vec(&super::paginate(source, markdown)).unwrap();
            buf.len()
        })
    }

    #[unsafe(no_mangle)]
    pub extern "C" fn output() -> *const u8 {
        BUFFER.with_borrow(|buf| buf.as_ptr())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn headings_and_dividers() {
        let pages = paginate(
            "# Pitch\r\n- **Goal**\n## Demo\nใช้งานได้\n---\n---\nNext",
            true,
        );
        assert_eq!(pages.len(), 3);
        assert_eq!(pages[0]["body"], "• Goal");
        assert_eq!(pages[1]["body"], "ใช้งานได้");
        assert_eq!(pages[2]["title"], "Next");
    }

    #[test]
    fn no_dropped_text_or_broken_graphemes() {
        let source = "กิ้👨‍👩‍👧".repeat(510);
        let pages = paginate(&source, false);
        assert!(pages.len() > 1);
        let mut combined = String::new();
        for p in pages {
            let part = p["body"].as_str().unwrap();
            assert!(part.starts_with("กิ้"));
            combined.push_str(part);
        }
        assert_eq!(combined, source);
    }

    #[test]
    fn plain_text_is_literal() {
        assert!(paginate("  \n---", false).is_empty());
        assert_eq!(paginate("# Heading\n**Two**", false)[0]["body"], "**Two**");
    }
}
