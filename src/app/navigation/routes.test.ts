import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { APP_ROUTE_PATTERNS, buildRoutePath, isKnownRoutePath, parseRoutePath } from './routes';

describe('navigation routes', () => {
  it('builds canonical Portuguese paths with optional itemId', () => {
    assert.equal(buildRoutePath('overview'), '/');
    assert.equal(buildRoutePath('approvals'), '/aprovacoes');
    assert.equal(buildRoutePath('approvals', 'del-123'), '/aprovacoes/del-123');
    assert.equal(buildRoutePath('projects', 'proj-1'), '/projetos/proj-1');
    assert.equal(buildRoutePath('financial'), '/financeiro');
    assert.equal(buildRoutePath('financial', 'inv-9'), '/financeiro/inv-9');
  });

  it('parses Portuguese and English route segments with deep-link ids', () => {
    assert.deepEqual(parseRoutePath('/'), { section: 'overview', itemId: null });
    assert.deepEqual(parseRoutePath('/aprovacoes/del-123'), {
      section: 'approvals',
      itemId: 'del-123',
    });
    assert.deepEqual(parseRoutePath('/projetos/proj-99/'), {
      section: 'projects',
      itemId: 'proj-99',
    });
    assert.deepEqual(parseRoutePath('/financeiro'), { section: 'financial', itemId: null });
    assert.deepEqual(parseRoutePath('/approvals/abc'), {
      section: 'approvals',
      itemId: 'abc',
    });
    assert.deepEqual(parseRoutePath('/rota-desconhecida'), {
      section: 'overview',
      itemId: null,
    });
  });

  it('distinguishes valid deep links, /login, and public legal pages from unknown 404 routes', () => {
    assert.equal(isKnownRoutePath('/'), true);
    assert.equal(isKnownRoutePath('/login'), true);
    assert.equal(isKnownRoutePath('/login/'), true);
    assert.equal(isKnownRoutePath('/privacidade'), true);
    assert.equal(isKnownRoutePath('/privacidade/'), true);
    assert.equal(isKnownRoutePath('/termos'), true);
    assert.equal(isKnownRoutePath('/termos/'), true);
    assert.equal(isKnownRoutePath('/aprovacoes/del-123'), true);
    assert.equal(isKnownRoutePath('/projetos/proj-99'), true);
    assert.equal(isKnownRoutePath('/financeiro/inv-9'), true);
    assert.equal(isKnownRoutePath('/configuracoes'), true);

    assert.equal(isKnownRoutePath('/rota-desconhecida'), false);
    assert.equal(isKnownRoutePath('/nao-existe/123'), false);
    assert.equal(isKnownRoutePath('/projetos/proj-1/extra'), false);
    assert.equal(isKnownRoutePath('/resultados/extra'), false);
    assert.equal(isKnownRoutePath('/login/extra'), false);
    assert.equal(isKnownRoutePath('/privacidade/extra'), false);
    assert.equal(isKnownRoutePath('/termos/extra'), false);
    assert.ok(APP_ROUTE_PATTERNS.includes('/login'));
    assert.ok(APP_ROUTE_PATTERNS.includes('/privacidade'));
    assert.ok(APP_ROUTE_PATTERNS.includes('/termos'));
    assert.ok(APP_ROUTE_PATTERNS.includes('/aprovacoes/:itemId'));
  });

  it('keeps nginx.conf SPA 200 locations in sync with APP_ROUTE_PATTERNS and 404 fallback', () => {
    const nginxConf = fs.readFileSync(path.resolve(process.cwd(), 'nginx.conf'), 'utf8');

    assert.match(nginxConf, /location\s+\^~\s+\/assets\/\s*\{[\s\S]*?try_files\s+\$uri\s+=404;/);
    assert.match(nginxConf, /location\s+\/\s*\{[\s\S]*?error_page\s+404\s+\/index\.html;[\s\S]*?try_files\s+\$uri\s+\$uri\/\s+=404;/);

    const exactRoot = /location\s+=\s+\/\s*\{/.test(nginxConf);
    assert.equal(exactRoot, true, 'nginx.conf deve cobrir a rota raiz = /');

    const regexLocations = Array.from(
      nginxConf.matchAll(/location\s+~\s+(\^[^\s{]+)\s*\{/g),
      (m) => new RegExp(m[1]),
    );
    assert.ok(regexLocations.length >= 2, 'nginx.conf deve definir locations regex para rotas da SPA');

    const matchesSpa200 = (pathname: string) =>
      pathname === '/' || regexLocations.some((re) => re.test(pathname));

    for (const pattern of APP_ROUTE_PATTERNS) {
      const concrete = pattern.replace(':itemId', 'item-teste-123');
      assert.equal(
        matchesSpa200(concrete),
        true,
        `Rota ${pattern} (${concrete}) não está coberta com HTTP 200 no nginx.conf`,
      );
    }

    for (const unknown of ['/rota-desconhecida', '/projetos/a/b', '/resultados/extra', '/login/extra']) {
      assert.equal(
        matchesSpa200(unknown),
        false,
        `Rota desconhecida ${unknown} deveria cair no fallback 404 do nginx.conf`,
      );
    }
  });
});
