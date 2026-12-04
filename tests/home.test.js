import assert from 'node:assert/strict';
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { home } from '../src/i18n/home.ts';

const siteRoot = new URL('../dist/', import.meta.url);
const locales = ['en', 'de', 'fr', 'es', 'zh-hans', 'zh-hant', 'ja', 'it', 'ru'];
const appStore = 'https://apps.apple.com/app/id6759309295';

for (const locale of locales) {
    test(`${locale}: homepage exposes both downloads, the shared beta link, and existing local destinations`, () => {
        const copy = home[locale];
        const html = readFileSync(new URL(`${locale === 'en' ? '' : `${locale}/`}index.html`, siteRoot), 'utf8');
        assert.match(html, /<title>[^<]*iOS[^<]*macOS/);
        assert.match(html, /rel="canonical"/);
        for (const platform of ['iphone', 'mac']) {
            assert.equal(html.split(`href="${appStore}?platform=${platform}"`).length - 1, 1);
        }
        for (const destination of [
            'https://github.com/KeeForge/KeeForge/releases/latest',
            'https://testflight.apple.com/join/mPAT4f1a',
            'mailto:support@keeforge.com',
        ]) assert.ok(html.includes(`href="${destination}"`), destination);
        assert.equal((html.match(/href="https:\/\/testflight\.apple\.com\/join\//g) ?? []).length, 1);
        assert.ok(html.includes(copy.beta.cta.replaceAll('&', '&amp;')));
        assert.equal((html.match(/class="faq-symbol"/g) ?? []).length, 8);
        assert.equal(copy.faq.items.length, 8);
        assert.ok(copy.hero.h1.includes('iPhone') && copy.hero.h1.includes('iPad') && copy.hero.h1.includes('Mac'));
        assert.ok(copy.features[0].iosNote.includes('Dropbox'));
        assert.ok(copy.features[0].macNote.includes('WebDAV'));
        for (const match of html.matchAll(/(?:href|src)="(\/[^"?#]*)/g)) {
            let path = match[1].slice(1);
            if (!path || path.endsWith('/')) path += 'index.html';
            if (!path.split('/').at(-1).includes('.')) path += '/index.html';
            assert.ok(existsSync(new URL(path, siteRoot)), `Missing local destination: ${match[1]}`);
        }
    });
}

test('new homepage text is present in every shipped locale', () => {
    const newText = copy => [copy.hero.h1, copy.hero.lead, copy.downloads.ios,
        copy.downloads.mac, copy.downloads.direct, copy.nav.download, copy.nav.menu,
        copy.everyday.title, copy.screenshots.iosEditAlt, ...copy.features.map(f => f.body)];
    for (const locale of locales.slice(1)) {
        const translated = newText(home[locale]);
        const english = newText(home.en);
        translated.forEach((value, i) => {
            assert.ok(value.trim(), `${locale}: empty copy at ${i}`);
            // "Menu" is also French and Italian.
            if (i !== 6) assert.notEqual(value, english[i], `${locale}: untranslated copy at ${i}`);
        });
    }
});

const addedLocales = [
    { code: 'it', label: 'Italiano' },
    { code: 'ru', label: 'Русский' },
];

for (const { code, label } of addedLocales) {
    test(`every translated page exposes the ${label} alternative and keeps ${label} navigation local`, () => {
        for (const page of ['', 'privacy/', 'vs/keepassium/', 'vs/strongbox/', 'best-keepass-app-iphone/']) {
            const localePath = `/${code}/${page}`;
            for (const locale of locales) {
                const path = `${locale === 'en' ? '' : `${locale}/`}${page}index.html`;
                const html = readFileSync(new URL(path, siteRoot), 'utf8');
                assert.ok(html.includes(`hreflang="${code}" href="https://keeforge.com${localePath}"`), `${path}: ${label} SEO alternative`);
                if (locale === code) {
                    assert.match(html, new RegExp(`<html lang="${code}">`));
                    assert.match(html, new RegExp(`aria-current="true"[^>]*>${label}<`));
                    assert.ok(html.includes(`href="/${code}/"`), `${path}: ${label} homepage`);
                } else {
                    assert.ok(html.includes(`href="${localePath}?setlang=1"`), `${path}: ${label} language switcher`);
                }
            }
        }
    });
}

test('App Store links never pin a storefront, so visitors land in their own country', () => {
    const pages = readdirSync(siteRoot, { recursive: true }).filter((path) => path.endsWith('.html'));
    assert.ok(pages.length > 0);
    let appStoreLinks = 0;
    for (const page of pages) {
        const html = readFileSync(new URL(page, siteRoot), 'utf8');
        for (const [url] of html.matchAll(/https?:\/\/(?:apps|itunes)\.apple\.com\/[^"'\s<>]*/g)) {
            // The comparison guide also cites other apps' listings, which must stay unpinned too.
            if (url.includes('id6759309295')) {
                appStoreLinks += 1;
                assert.ok(url.startsWith(`${appStore}`), `${page}: ${url}`);
            }
            assert.doesNotMatch(url, /apple\.com\/[a-z]{2}(?:-[a-z]+)?\//i, `${page}: ${url}`);
        }
    }
    assert.ok(appStoreLinks > 0);
});

test('the iPhone guide is translated for every locale, with the same shape as English', () => {
    const load = (code) => JSON.parse(readFileSync(new URL(`../src/i18n/guide/${code}.json`, import.meta.url), 'utf8'));
    const en = load('en');
    const compare = (a, b, path) => {
        assert.equal(Array.isArray(b), Array.isArray(a), `${path}: type`);
        if (typeof a === 'string') {
            assert.equal(typeof b, 'string', `${path}: type`);
            assert.ok(b.trim(), `${path}: empty`);
        } else if (Array.isArray(a)) {
            assert.equal(b.length, a.length, `${path}: length`);
            a.forEach((item, i) => compare(item, b[i], `${path}[${i}]`));
        } else {
            assert.deepEqual(Object.keys(b).sort(), Object.keys(a).sort(), `${path}: keys`);
            for (const key of Object.keys(a)) compare(a[key], b[key], `${path}.${key}`);
        }
    };
    for (const locale of locales.slice(1)) {
        const copy = load(locale);
        compare(en, copy, locale);
        assert.notEqual(copy.heading, en.heading, `${locale}: untranslated heading`);
        const html = readFileSync(new URL(`${locale}/best-keepass-app-iphone/index.html`, siteRoot), 'utf8');
        assert.match(html, new RegExp(`<html lang="${locale}">`));
        assert.ok(html.includes(`rel="canonical" href="https://keeforge.com/${locale}/best-keepass-app-iphone/"`), `${locale}: canonical`);
        for (const page of ['', 'vs/keepassium/', 'vs/strongbox/']) {
            const linking = readFileSync(new URL(`${locale}/${page}index.html`, siteRoot), 'utf8');
            assert.ok(linking.includes(`href="/${locale}/best-keepass-app-iphone/"`), `${locale}/${page}: links the guide`);
        }
    }
});

test('every built page has exactly one self-referencing canonical', () => {
    const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
        e.isDirectory() ? walk(new URL(`${e.name}/`, dir)) : e.name === 'index.html' ? [new URL(e.name, dir)] : []);
    const pages = walk(siteRoot);
    assert.ok(pages.length > 40, `found ${pages.length} pages`);
    for (const file of pages) {
        const expected = `https://keeforge.com/${file.href.slice(siteRoot.href.length).replace(/index\.html$/, '')}`;
        const html = readFileSync(file, 'utf8');
        const canonicals = [...html.matchAll(/rel="canonical" href="([^"]*)"/g)].map((m) => m[1]);
        assert.deepEqual(canonicals, [expected], expected);
    }
});
