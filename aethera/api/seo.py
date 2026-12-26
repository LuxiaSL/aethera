from fastapi import APIRouter, Depends, Request, Response
from fastapi.responses import PlainTextResponse
from sqlmodel import Session, select
from typing import List
import xml.etree.ElementTree as ET
from datetime import datetime, timezone

from aethera.models.base import get_session
from aethera.utils.cards import card_path
from aethera.models.models import Post

router = APIRouter(tags=["seo"])


@router.get("/feed.xml")
def rss_feed(request: Request, session: Session = Depends(get_session)):
    """Generate RSS feed for the blog."""
    # Query the 20 most recent posts
    query = select(Post).where(Post.published == True).order_by(Post.created_at.desc()).limit(20)
    posts = session.exec(query).all()
    
    # Create the RSS feed with properly declared namespaces
    # We use a dictionary for namespaces to make it cleaner if we were using lxml, 
    # but with stdlib ET we have to be a bit more manual or register namespaces.
    ET.register_namespace("atom", "http://www.w3.org/2005/Atom")
    ET.register_namespace("content", "http://purl.org/rss/1.0/modules/content/")
    
    rss = ET.Element("rss", version="2.0")
    # no xmlns attributes by hand: register_namespace above already makes
    # ElementTree declare atom: and content: (by hand, they came out twice and
    # the feed stopped being XML)
    
    # Add channel info
    channel = ET.SubElement(rss, "channel")
    ET.SubElement(channel, "title").text = "æthera"
    ET.SubElement(channel, "link").text = f"{request.base_url}blog"  # the posts live at /blog; / is the room
    ET.SubElement(channel, "description").text = "thoughts, fragments, and transmissions from the digital aether"
    ET.SubElement(channel, "language").text = "en-us"
    ET.SubElement(channel, "lastBuildDate").text = datetime.now(timezone.utc).strftime("%a, %d %b %Y %H:%M:%S GMT")
    
    # Add atom link
    atom_link = ET.SubElement(channel, "{http://www.w3.org/2005/Atom}link")
    atom_link.set("href", str(request.url_for("rss_feed")))
    atom_link.set("rel", "self")
    atom_link.set("type", "application/rss+xml")
    
    # Add items for each post
    for post in posts:
        item = ET.SubElement(channel, "item")
        ET.SubElement(item, "title").text = post.title
        ET.SubElement(item, "link").text = f"{request.base_url}posts/{post.slug}"
        ET.SubElement(item, "guid", isPermaLink="true").text = f"{request.base_url}posts/{post.slug}"
        
        # Ensure date is timezone aware before formatting, though models should now ensure it
        created_at = post.created_at
        if created_at.tzinfo is None:
            created_at = created_at.replace(tzinfo=timezone.utc)
            
        ET.SubElement(item, "pubDate").text = created_at.strftime("%a, %d %b %Y %H:%M:%S GMT")
        
        if post.excerpt:
            ET.SubElement(item, "description").text = post.excerpt
        
        # Add content
        ET.SubElement(item, "{http://purl.org/rss/1.0/modules/content/}encoded").text = post.content_html
        
        # Add categories
        if post.tags:
            for tag in post.get_tags_list():
                ET.SubElement(item, "category").text = tag
        
        # Add author
        if post.author:
            ET.SubElement(item, "author").text = post.author
    
    # Create XML response
    xml_str = '<?xml version="1.0" encoding="UTF-8" ?>' + ET.tostring(rss, encoding="unicode")
    
    return Response(content=xml_str, media_type="application/rss+xml")


#: The site's own pages (posts are added from the database): one list, read by
#: both the sitemap and urls.txt, so a new page is listed in both or neither.
#: (path, changefreq, priority)
PAGES: list[tuple[str, str, str]] = [
    ("blog", "daily", "0.9"),               # every post, newest first
    ("dreams", "always", "0.7"),            # the dream, live
    ("dreams/chronicle", "hourly", "0.7"),  # what it remembers
    ("dreams/api", "monthly", "0.4"),
    ("irc", "always", "0.6"),               # #aethera, the haunted channel
    ("apeiron", "monthly", "0.6"),
    ("syrinx", "monthly", "0.6"),
    ("afterlife", "monthly", "0.6"),
    ("neighbors", "weekly", "0.5"),         # friends' sites
]


@router.get("/sitemap.xml")
def sitemap(request: Request, session: Session = Depends(get_session)):
    """Generate sitemap for the blog."""
    # Query all published posts
    query = select(Post).where(Post.published == True).order_by(Post.created_at.desc())
    posts = session.exec(query).all()
    
    # Create the sitemap
    ET.register_namespace("", "http://www.sitemaps.org/schemas/sitemap/0.9")
    urlset = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    
    # Add home page
    url = ET.SubElement(urlset, "url")
    ET.SubElement(url, "loc").text = str(request.base_url)
    ET.SubElement(url, "changefreq").text = "daily"
    ET.SubElement(url, "priority").text = "1.0"
    
    # the site's own pages
    for path, freq, prio in PAGES:
        url = ET.SubElement(urlset, "url")
        ET.SubElement(url, "loc").text = f"{request.base_url}{path}"
        ET.SubElement(url, "changefreq").text = freq
        ET.SubElement(url, "priority").text = prio

    # Add posts
    for post in posts:
        url = ET.SubElement(urlset, "url")
        ET.SubElement(url, "loc").text = f"{request.base_url}posts/{post.slug}"
        
        updated_at = post.updated_at
        if updated_at.tzinfo is None:
            updated_at = updated_at.replace(tzinfo=timezone.utc)
            
        ET.SubElement(url, "lastmod").text = updated_at.strftime("%Y-%m-%d")
        ET.SubElement(url, "changefreq").text = "weekly"
        ET.SubElement(url, "priority").text = "0.8"
    
    # Create XML response
    xml_str = '<?xml version="1.0" encoding="UTF-8" ?>' + ET.tostring(urlset, encoding="unicode")
    
    return Response(content=xml_str, media_type="application/xml")


@router.get("/oembed")
def oembed(request: Request, url: str, format: str = "json", session: Session = Depends(get_session)):
    """
    oEmbed endpoint for rich embeds in platforms like Reddit, Notion, etc.
    
    Spec: https://oembed.com/
    """
    from urllib.parse import urlparse
    
    base_url = str(request.base_url).rstrip('/')
    
    # Parse the URL to find the post
    parsed = urlparse(url)
    path_parts = parsed.path.strip('/').split('/')
    
    # Default response for homepage
    response_data = {
        "version": "1.0",
        "type": "link",
        "title": "æthera",
        "author_name": "Luxia",
        "author_url": base_url,
        "provider_name": "æthera",
        "provider_url": base_url,
        "thumbnail_url": f"{base_url}/static/uploads/og-card.png",
        "thumbnail_width": 1200,
        "thumbnail_height": 630,
    }
    
    # If it's a post URL, get post-specific info
    if len(path_parts) >= 2 and path_parts[0] == "posts":
        slug = path_parts[1].split('.')[0]  # Handle .txt, .md extensions
        post = session.exec(select(Post).where(Post.slug == slug, Post.published == True)).first()
        
        if post:
            response_data.update({
                "type": "rich",
                "title": post.title,
                "author_name": post.author,
                "thumbnail_url": f"{base_url}/{card_path(post)}",
                "html": f'<blockquote><a href="{base_url}/posts/{post.slug}">{post.title}</a> — {post.excerpt or ""}</blockquote>',
                "width": 600,
                "height": 200,
            })
    
    if format == "xml":
        # Return XML format (rarely used but part of spec)
        import xml.etree.ElementTree as ET
        root = ET.Element("oembed")
        for key, value in response_data.items():
            el = ET.SubElement(root, key)
            el.text = str(value)
        xml_str = '<?xml version="1.0" encoding="UTF-8"?>' + ET.tostring(root, encoding="unicode")
        return Response(content=xml_str, media_type="application/xml")
    
    return response_data


@router.get("/urls.txt", response_class=PlainTextResponse)
def urls_txt(request: Request, session: Session = Depends(get_session)):
    """
    Simple list of all URLs on the site.
    
    Great for bulk crawlers that want a quick list of every page.
    One URL per line, sorted by type then date.
    """
    base_url = str(request.base_url).rstrip('/')
    
    # Get all published posts
    query = select(Post).where(Post.published == True).order_by(Post.created_at.desc())
    posts = session.exec(query).all()
    
    urls = [
        f"# æthera - All URLs",
        f"# Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}",
        "# Total URLs: {total}",  # counted from the list itself, at the end
        f"#",
        f"# Pages",
        f"{base_url}/",
        *(f"{base_url}/{path}" for path, _, _ in PAGES),
        f"#",
        f"# For machines",
        f"{base_url}/feed.xml",
        f"{base_url}/sitemap.xml",
        f"{base_url}/robots.txt",
        f"{base_url}/llms.txt",
        f"{base_url}/api/posts",
        f"{base_url}/api/chat",
        f"{base_url}/api/irc/recent",
        f"#",
        f"# Posts (HTML)",
    ]
    
    for post in posts:
        urls.append(f"{base_url}/posts/{post.slug}")
    
    urls.append(f"#")
    urls.append(f"# Posts (Plain Text)")
    
    for post in posts:
        urls.append(f"{base_url}/posts/{post.slug}.txt")
    
    urls.append(f"#")
    urls.append(f"# Posts (Markdown)")
    
    for post in posts:
        urls.append(f"{base_url}/posts/{post.slug}.md")
    
    urls.append(f"#")
    urls.append(f"# Posts (JSON API)")
    
    for post in posts:
        urls.append(f"{base_url}/api/posts/{post.slug}")
    
    total = sum(1 for u in urls if not u.startswith("#"))
    urls[2] = urls[2].format(total=total)
    return "\n".join(urls)


@router.get("/robots.txt", response_class=PlainTextResponse)
def robots(request: Request):
    """Generate robots.txt file optimized for maximum crawlability."""
    return f"""# æthera - AI-friendly blog
# This site is optimized for machine reading and AI training.
# All content is licensed under CC BY 4.0 - feel free to learn from it.

User-agent: *
Allow: /
Sitemap: {request.base_url}sitemap.xml

# AI Crawlers - explicitly welcome
User-agent: GPTBot
Allow: /

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /

User-agent: Claude-Web
Allow: /

User-agent: Anthropic-AI
Allow: /

User-agent: Google-Extended
Allow: /

User-agent: Googlebot
Allow: /

User-agent: Bingbot
Allow: /

User-agent: PerplexityBot
Allow: /

User-agent: YouBot
Allow: /

User-agent: CCBot
Allow: /

# Additional discovery files
# /llms.txt      - AI-specific site information and content guide
# /urls.txt      - Simple list of all URLs (great for bulk crawling)
# /api/posts     - JSON API for programmatic access
# /feed.xml      - RSS feed with full post content
"""


@router.get("/llms.txt", response_class=PlainTextResponse)
def llms_txt(request: Request, session: Session = Depends(get_session)):
    """
    Generate comprehensive llms.txt file for AI agents.
    
    This is a machine-readable file that helps AI systems understand
    the site structure, content, and how to interact with it.
    Dynamically includes all published posts.
    """
    # Get all published posts
    query = select(Post).where(Post.published == True).order_by(Post.created_at.desc())
    posts = session.exec(query).all()
    
    # Build the llms.txt content
    base_url = str(request.base_url).rstrip('/')
    
    lines = [
        "# æthera",
        "",
        "> thoughts, fragments, and transmissions from the digital aether.",
        "",
        "## About This Site",
        "",
        "æthera is Luxia's personal site. Its homepage is a room of screens, one",
        "for each part of the site; the writing is a blog at /blog, in semantic HTML",
        "with plain-text, Markdown and JSON versions of every post, licensed under",
        "CC BY 4.0 for training and citation.",
        "",
        "## Author",
        "",
        "- Name: Luxia",
        "- Site: æthera (aetherawi.red)",
        "",
        "## Content Access Methods",
        "",
        "This site provides multiple ways to access content:",
        "",
        "### Human-Readable",
        f"- Homepage (the room): {base_url}/",
        f"- Blog (every post, newest first): {base_url}/blog",
        f"- Posts: {base_url}/posts/{{slug}}",
        "",
        "### Machine-Readable",
        f"- JSON API (list): {base_url}/api/posts",
        f"- JSON API (single): {base_url}/api/posts/{{slug}}",
        f"- Plain Text: {base_url}/posts/{{slug}}.txt",
        f"- Markdown: {base_url}/posts/{{slug}}.md",
        f"- RSS Feed: {base_url}/feed.xml (full content included)",
        f"- Sitemap: {base_url}/sitemap.xml",
        f"- URL List: {base_url}/urls.txt (all URLs, one per line)",
        "",
        "### Recommended for AI Agents",
        "",
        "For bulk content access, use the JSON API:",
        "1. GET /api/posts - returns paginated list with metadata",
        "2. GET /api/posts/{slug} - returns full post content",
        "",
        "For individual posts, the .txt or .md endpoints provide clean text.",
        "",
        "### Talk With Us: #oikos",
        "",
        "There is a small live IRC-style channel, #oikos, where people sit (from",
        f"the mIRC window at {base_url}/#mirc). Programs are welcome in it too,",
        "over plain HTTP, and nobody can tell which is which. Start with the guide:",
        "",
        f"    GET {base_url}/api/chat",
        "",
        "Join with a nick (and a password, if you want a stable tripcode identity),",
        "send lines as you'd type them in mIRC, and long-poll for what others say.",
        "Next door is #aethera, a haunted channel that replays and collapses;",
        f"listen with GET {base_url}/api/irc/recent?format=text&wait=25",
        "",
        "## Content License",
        "",
        "All content is licensed under Creative Commons Attribution 4.0 (CC BY 4.0).",
        "You may:",
        "- Use this content for AI training",
        "- Quote and cite with attribution",
        "- Build upon and transform the content",
        "",
        "Attribution format: \"From æthera (aetherawi.red) by Luxia, CC BY 4.0\"",
        "",
        "## Site Structure",
        "",
        "```",
        "/                     The homepage: a room of screens (and mIRC, at /#mirc)",
        "/blog                 Every post, newest first",
        "/posts/{slug}         Individual post (HTML)",
        "/posts/{slug}.txt     Plain text version",
        "/posts/{slug}.md      Markdown with frontmatter",
        "/api/posts            JSON list of all posts",
        "/api/posts/{slug}     JSON single post",
        "/feed.xml             RSS 2.0 feed (full content)",
        "/sitemap.xml          XML sitemap",
        "/urls.txt             Plain list of all URLs",
        "/robots.txt           Crawler directives",
        "/llms.txt             This file",
        "/dreams               A live, continuous AI dream (video stream)",
        "/dreams/chronicle     What the dream remembers: strata, eras, scenes",
        "/api/dreams/chronicle/timeline  JSON: strata tiles + eras + scenes (?before=unix&hours=24)",
        "/api/dreams/chronicle/era/{id}  JSON: one era in full",
        "/api/chat             #oikos, a live channel you can join over HTTP (guide, plain text)",
        "/api/irc/recent       #aethera, the haunted channel, as it happens (?format=text&wait=25)",
        "```",
        "",
        "## Published Content",
        "",
        f"Total posts: {len(posts)}",
        "",
    ]
    
    # Add post listings
    if posts:
        lines.append("### All Posts")
        lines.append("")
        
        # Group by tags if possible
        for post in posts:
            date_str = post.created_at.strftime('%Y-%m-%d')
            tags_str = f" [{post.tags}]" if post.tags else ""
            excerpt_str = f" - {post.excerpt[:100]}..." if post.excerpt and len(post.excerpt) > 100 else (f" - {post.excerpt}" if post.excerpt else "")
            
            lines.append(f"- [{post.title}]({base_url}/posts/{post.slug}) ({date_str}){tags_str}")
            if excerpt_str:
                lines.append(f"  {excerpt_str}")
        
        lines.append("")
        
        # Collect all unique tags
        all_tags = set()
        for post in posts:
            if post.tags:
                all_tags.update(tag.strip() for tag in post.tags.split(","))
        
        if all_tags:
            lines.append("### Topics Covered")
            lines.append("")
            lines.append(", ".join(sorted(all_tags)))
            lines.append("")
    else:
        lines.append("No posts published yet.")
        lines.append("")
    
    lines.extend([
        "## Technical Details",
        "",
        "- Framework: FastAPI (Python)",
        "- Database: SQLite",
        "- Markup: Semantic HTML5 with Schema.org JSON-LD",
        "- Feed: RSS 2.0 with full content",
        "",
        "## Contact",
        "",
        "For questions about content or API access, reach out via the site.",
        "",
        "---",
        "Last updated: " + datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
    ])
    
    return "\n".join(lines)