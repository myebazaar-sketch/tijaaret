<?php
declare(strict_types=1);

require __DIR__ . '/data/articles.php';

$slug = null;
if (isset($_GET['slug']) && $_GET['slug'] !== '') {
    $slug = filter_var($_GET['slug'], FILTER_SANITIZE_FULL_SPECIAL_CHARS);
} elseif (isset($_SERVER['PATH_INFO']) && $_SERVER['PATH_INFO'] !== '') {
    $pathSlug = trim($_SERVER['PATH_INFO'], '/');
    if ($pathSlug !== '') {
        $slug = filter_var($pathSlug, FILTER_SANITIZE_FULL_SPECIAL_CHARS);
    }
}
$article = null;
foreach ($articles as $item) {
    if ($item['slug'] === $slug) {
        $article = $item;
        break;
    }
}

if (!$article) {
    header('HTTP/1.1 404 Not Found');
    echo '<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Article not found</title></head><body><h1>Article not found</h1><p>The requested article is not available.</p><p><a href="/">Return home</a></p></body></html>';
    exit;
}

function renderArticleContent(string $content): string
{
    $allowedTags = ['h1', 'h2', 'h3', 'h4', 'p', 'strong', 'em', 'ul', 'ol', 'li', 'br', 'a', 'img', 'iframe'];
    $allowedAttributes = [
        'a' => ['href', 'title', 'target', 'rel'],
        'img' => ['src', 'alt', 'title'],
        'iframe' => ['src', 'title', 'allow', 'allowfullscreen', 'loading'],
    ];

    $html = '<div>' . $content . '</div>';
    $doc = new DOMDocument();
    libxml_use_internal_errors(true);
    $doc->loadHTML('<?xml encoding="utf-8"?>' . $html, LIBXML_HTML_NOIMPLIED | LIBXML_HTML_NODEFDTD);
    libxml_clear_errors();

    $sanitizeNode = function (DOMNode $node) use (&$sanitizeNode, $doc, $allowedTags, $allowedAttributes) {
        if ($node instanceof DOMText) {
            return $doc->createTextNode($node->nodeValue);
        }

        if (!($node instanceof DOMElement)) {
            return $doc->createTextNode($node->textContent);
        }

        $tag = strtolower($node->tagName);
        if (!in_array($tag, $allowedTags, true)) {
            $fragment = $doc->createDocumentFragment();
            foreach ($node->childNodes as $child) {
                $fragment->appendChild($sanitizeNode($child));
            }
            return $fragment;
        }

        $element = $doc->createElement($tag);
        if (isset($allowedAttributes[$tag])) {
            foreach ($allowedAttributes[$tag] as $attrName) {
                if (!$node->hasAttribute($attrName)) {
                    continue;
                }

                $attrValue = $node->getAttribute($attrName);
                if ($attrValue === '') {
                    continue;
                }

                if (in_array($attrName, ['href', 'src'], true)) {
                    $cleanValue = trim($attrValue);
                    if (preg_match('/^\s*javascript:/i', $cleanValue)) {
                        continue;
                    }

                    if ($tag === 'iframe' && $attrName === 'src') {
                        $parsed = parse_url($cleanValue);
                        $host = $parsed['host'] ?? '';
                        $path = $parsed['path'] ?? '';
                        $allowedHosts = ['www.youtube.com', 'youtube.com', 'www.youtube-nocookie.com', 'youtube-nocookie.com'];

                        if ($parsed['scheme'] !== 'https' || !in_array($host, $allowedHosts, true) || !str_starts_with($path, '/embed/')) {
                            continue;
                        }
                    }

                    if ($attrName === 'href' && preg_match('/^\s*mailto:/i', $cleanValue) === 0 && parse_url($cleanValue, PHP_URL_SCHEME) !== null) {
                        $element->setAttribute('rel', 'noreferrer noopener');
                        $element->setAttribute('target', '_blank');
                    }

                    $element->setAttribute($attrName, $cleanValue);
                    continue;
                }

                $element->setAttribute($attrName, $attrValue);
            }
        }

        foreach ($node->childNodes as $child) {
            $element->appendChild($sanitizeNode($child));
        }

        return $element;
    };

    $wrapper = $doc->getElementsByTagName('div')->item(0);
    $cleanWrapper = $doc->createElement('div');
    foreach ($wrapper->childNodes as $child) {
        $cleanWrapper->appendChild($sanitizeNode($child));
    }

    $result = $doc->saveHTML($cleanWrapper);
    return preg_replace('~^<div>(.*)</div>$~s', '$1', $result) ?? '';
}
?>
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title><?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?></title>
  <meta name="description" content="<?= htmlspecialchars($article['text'], ENT_QUOTES, 'UTF-8') ?>">
  <?php
    $siteName = 'Al Saba Spices';
    $requestUri = isset($_SERVER['REQUEST_URI']) ? $_SERVER['REQUEST_URI'] : '/article.php/' . ($slug ?? '');
    $siteUrl = (isset($_SERVER['HTTP_HOST']) ? ((isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') ? 'https://' : 'http://') . $_SERVER['HTTP_HOST'] : 'https://www.alsabaspices.com');
    $pageUrl = $siteUrl . strtok($requestUri, '?');
    $logoUrl = $siteUrl . '/assets/brand-mark.svg';
    $ogImage = $article['image'];
    if (!preg_match('/^https?:\/\//i', $ogImage)) {
        $ogImage = $siteUrl . '/' . ltrim($ogImage, '/');
    }
    $ogImage = htmlspecialchars($ogImage, ENT_QUOTES, 'UTF-8');
  ?>
  <meta property="og:locale" content="en_US">
  <meta property="og:site_name" content="<?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?>">
  <meta property="og:title" content="<?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?>">
  <meta property="og:description" content="<?= htmlspecialchars($article['text'], ENT_QUOTES, 'UTF-8') ?>">
  <meta property="og:type" content="article">
  <meta property="og:url" content="<?= htmlspecialchars($pageUrl, ENT_QUOTES, 'UTF-8') ?>">
  <meta property="og:image" content="<?= $ogImage ?>">
  <meta property="og:image:alt" content="<?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?>">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="<?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?>">
  <meta name="twitter:description" content="<?= htmlspecialchars($article['text'], ENT_QUOTES, 'UTF-8') ?>">
  <meta name="twitter:image" content="<?= $ogImage ?>">
  <meta name="twitter:image:alt" content="<?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?>">
  <link rel="canonical" href="<?= htmlspecialchars($pageUrl, ENT_QUOTES, 'UTF-8') ?>">
  <link rel="stylesheet" href="/assets/app.css">

  <script type="application/ld+json">
  <?= json_encode([
    "@context" => "https://schema.org",
    "@type" => "Article",
    "headline" => $article['title'],
    "description" => $article['text'],
    "image" => [$article['image']],
    "author" => ["@type" => "Person", "name" => "Al Saba Spices"],
    "publisher" => ["@type" => "Organization", "name" => $siteName, "logo" => ["@type" => "ImageObject", "url" => $logoUrl]],
    "mainEntityOfPage" => ["@type" => "WebPage", "@id" => $pageUrl]
  ], JSON_UNESCAPED_SLASHES|JSON_PRETTY_PRINT) ?>
  </script>
</head>
<body>
  <nav class="topbar">
    <a class="topbar-brand" href="/">
      <img src="/assets/brand-mark.svg" alt="Al Saba Spices logo">
      <div class="brand-name">Al Saba Spices</div>
    </a>
    <div class="topbar-links">
      <a href="/">Home</a>
      <a href="/faq.php">FAQ</a>
    </div>
  </nav>
  <main class="section" style="padding-top: 6rem; max-width: 840px; margin: 0 auto;">
    <article class="article-card" style="width: 100%; min-width: auto; height: auto;">
      <img loading="lazy" decoding="async" src="<?= htmlspecialchars($article['image'], ENT_QUOTES, 'UTF-8') ?>" alt="<?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?>">
      <h1><?= htmlspecialchars($article['title'], ENT_QUOTES, 'UTF-8') ?></h1>
      <div class="article-body" style="margin-top: 1rem; color: #F7EEDC; line-height: 1.9;">
        <?= renderArticleContent($article['content']) ?>
      </div>
      <p style="margin-top: 1.5rem;"><a class="btn" href="/">Back to home</a></p>
    </article>
  </main>
</body>
</html>
