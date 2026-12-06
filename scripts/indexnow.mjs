// Avisa os motores de pesquisa do IndexNow (Bing, que alimenta o ChatGPT e o
// Copilot, e também Yandex, Seznam e Naver) de que o site mudou. Lê o mapa do
// site publicado e envia todos os endereços. Corre no GitHub Actions depois de
// cada publicação em produção (.github/workflows/indexnow.yml).
//
// Precisa de SITE_URL (o domínio do site) e INDEXNOW_CHAVE (a chave é pública:
// é o nome e o conteúdo do ficheiro public/<chave>.txt).

const site = (process.env.SITE_URL || '').trim().replace(/\/+$/, '');
const chave = (process.env.INDEXNOW_CHAVE || '').trim();
const servico = (process.env.INDEXNOW_SERVICO || 'https://api.indexnow.org/indexnow').trim();

if (!/^https:\/\/[^/]+$/.test(site) || !/^[a-zA-Z0-9-]{8,128}$/.test(chave)) {
  console.error('Faltam SITE_URL (https://dominio) ou INDEXNOW_CHAVE.');
  process.exit(1);
}

async function texto(url) {
  const r = await fetch(url, { headers: { 'user-agent': 'indexnow-ml-seguros' } });
  if (!r.ok) throw new Error(`${url} respondeu ${r.status}`);
  return r.text();
}

async function enderecos(url) {
  const xml = await texto(url);
  const locs = [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1]);
  if (/<sitemapindex[\s>]/.test(xml)) return (await Promise.all(locs.map(enderecos))).flat();
  return locs;
}

const ficheiro = `${site}/${chave}.txt`;
if ((await texto(ficheiro)).trim() !== chave) {
  console.error(`O ficheiro da chave (${ficheiro}) não tem a chave certa.`);
  process.exit(1);
}

const urls = [...new Set(await enderecos(`${site}/sitemap-index.xml`))].filter((u) => u.startsWith(`${site}/`));
if (!urls.length) {
  console.error('O mapa do site não tem endereços.');
  process.exit(1);
}

const r = await fetch(servico, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(site).host, key: chave, keyLocation: ficheiro, urlList: urls }),
});
console.log(`IndexNow: ${urls.length} endereços enviados, resposta ${r.status}.`);
if (r.status !== 200 && r.status !== 202) {
  console.error(await r.text());
  process.exit(1);
}
