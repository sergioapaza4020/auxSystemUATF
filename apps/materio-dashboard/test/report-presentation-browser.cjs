const assert = require('node:assert/strict');
const { execFileSync, spawn } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } = require('node:fs');
const { createRequire } = require('node:module');
const { basename, dirname, join, resolve, sep } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const [api, output] = process.argv.slice(2);
const token = process.env.REPORT3_BROWSER_TOKEN;
const app = resolve(__dirname, '..');
const fixture = join(__dirname, 'report-presentation-browser');
const config = join(fixture, 'vite.config.mts');
const origin = 'http://127.0.0.1:4331';
assert.match(api, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.ok(token);
const cache = join(app, 'node_modules', '.cache');
mkdirSync(cache, { recursive: true });
const temp = mkdtempSync(join(cache, 'report3-edge-'));
const bundled = join(temp, 'build');
const cli = join(
  dirname(createRequire(require.resolve('vitest/package.json')).resolve('vite/package.json')),
  'bin',
  'vite.js',
);

async function main() {
  let server, edge, ws, session;
  let sequence = 0;
  const requests = new Map();
  const responses = [];
  const sentPatches = [];
  try {
    execFileSync(process.execPath, [cli, 'build', '--config', config, '--outDir', bundled], {
      cwd: app,
      windowsHide: true,
      timeout: 60000,
    });
    server = spawn(
      process.execPath,
      [
        cli,
        'preview',
        '--config',
        config,
        '--host',
        '127.0.0.1',
        '--port',
        '4331',
        '--strictPort',
        '--outDir',
        bundled,
      ],
      { cwd: app, windowsHide: true, stdio: 'ignore' },
    );
    for (let tries = 0; tries < 60; tries++) {
      try {
        if ((await fetch(origin)).ok) break;
      } catch {}
      await delay(150);
    }

    edge = spawn(
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      [
        '--headless=new',
        '--no-first-run',
        '--disable-background-networking',
        '--remote-debugging-port=0',
        '--user-data-dir=' + join(temp, 'profile'),
        'about:blank',
      ],
      { windowsHide: true, stdio: 'ignore' },
    );
    const endpoint = join(temp, 'profile', 'DevToolsActivePort');
    for (let tries = 0; tries < 100 && !existsSync(endpoint); tries++) await delay(100);
    const [port, resource] = readFileSync(endpoint, 'utf8').trim().split(/\r?\n/);
    ws = new WebSocket('ws://127.0.0.1:' + port + resource);
    await new Promise((done, fail) => {
      ws.addEventListener('open', done, { once: true });
      ws.addEventListener('error', fail, { once: true });
    });
    ws.onmessage = ({ data }) => {
      const reply = JSON.parse(String(data));
      if (reply.method === 'Network.requestWillBeSent') {
        const { url, method, postData } = reply.params.request;
        if (method === 'PATCH' && url === api + '/api/reports/contexts/1/draft' && postData) {
          const { contextKey, version } = JSON.parse(postData);
          sentPatches.push({ contextKey, version });
        }
      }
      if (reply.method === 'Network.responseReceived' && reply.params.response.url.startsWith(api + '/api/reports/')) {
        const { url, status, mimeType, headers } = reply.params.response;
        const { pathname, searchParams } = new URL(url);
        const contentType = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-type')?.[1];
        const disposition = Object.entries(headers).find(([name]) => name.toLowerCase() === 'content-disposition')?.[1];
        responses.push({
          route: pathname,
          status,
          mimeType,
          contentType,
          filename: disposition?.match(/filename="([^"]+)"/)?.[1],
          contextKey: searchParams.get('contextKey'),
          version: searchParams.get('version'),
        });
      }
      const request = requests.get(reply.id);
      if (!request) return;
      requests.delete(reply.id);
      clearTimeout(request.timer);
      if (reply.error) request.fail(new Error(reply.error.message));
      else request.done(reply.result);
    };
    function send(method, params = {}, sessionId = session) {
      const id = ++sequence;
      return new Promise((done, fail) => {
        const timer = setTimeout(() => fail(new Error(method + ' timed out')), 10000);
        requests.set(id, { done, fail, timer });
        ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
      });
    }
    const target = (await send('Target.getTargets')).targetInfos.find(({ type }) => type === 'page');
    session = (await send('Target.attachToTarget', { targetId: target.targetId, flatten: true })).sessionId;
    await send('Page.enable');
    await send('Network.enable');
    await send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: output }, null);
    const url = (params = {}) => origin + '/?' + new URLSearchParams({ api, token, ...params });
    const evalPage = async (expression) => {
      const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
      if (result.exceptionDetails) throw new Error('Browser expression error: ' + expression);
      return result.result.value;
    };
    const wait = async (expression) => {
      for (let attempt = 0; attempt < 120; attempt++) {
        if (await evalPage(expression)) return;
        await delay(120);
      }
      throw new Error(expression + ' timed out: ' + (await evalPage('document.body.innerText.slice(-2000)')));
    };
    const button = (caption) =>
      `[...document.querySelectorAll("button")].find(b => b.textContent.includes(${JSON.stringify(caption)}))`;
    const nav = 'document.querySelector(\'nav[aria-label="Secciones del informe"]\')';
    const sectionTitle = `${nav}?.querySelector('[data-report-section-title]')`;
    const compact = `${nav}?.querySelector('button[aria-haspopup="menu"]')`;
    const save = `${nav}?.querySelector('button.MuiButton-containedPrimary')`;
    const selectSection = async (id, label) => {
      if (await evalPage(`!!${compact}`)) {
        await evalPage(`${compact}.click()`);
        const item = `document.querySelector('[role="menuitemradio"][aria-controls="${id}"]')`;

        await wait(`!!${item}`);
        await evalPage(`${item}.click()`);
      } else {
        await evalPage(`${nav}.querySelector('a[href="#${id}"]').click()`);
      }
      await wait(
        `${sectionTitle}.textContent === ${JSON.stringify(label)} && document.activeElement.id === ${JSON.stringify(id)}`,
      );
      await wait(
        `document.getElementById(${JSON.stringify(id)}).getBoundingClientRect().top >= ${nav}.getBoundingClientRect().bottom - 2`,
      );
    };
    const select = (label) =>
      `[...document.querySelectorAll('[role="combobox"]')].find(e =>
        e.getAttribute('aria-labelledby')?.split(' ').some(id =>
          document.getElementById(id)?.textContent === ${JSON.stringify(label)}))`;
    const openSelect = async (label) => {
      await evalPage(`${select(label)}.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 }))`);
      await wait('!!document.querySelector("[role=listbox]")');
    };
    const option = (label) =>
      `[...document.querySelectorAll('[role="option"]')].find(e => e.textContent === ${JSON.stringify(label)})`;
    const choose = async (label) => {
      await evalPage(`${option(label)}.click()`);
      await wait('!document.querySelector("[role=listbox]")');
    };
    const type = async (label, value) => {
      await evalPage(
        `(() => { const input = document.getElementById([...document.querySelectorAll("label")].find(x=>x.textContent.includes(${JSON.stringify(label)})).htmlFor); input.focus(); input.select(); })()`,
      );
      await send('Input.insertText', { text: value });
    };
    async function waitFile(name) {
      const path = join(output, name);
      for (let tries = 0; !existsSync(path) && tries < 120; tries++) await delay(120);
      if (!existsSync(path))
        throw new Error('Download absent: ' + (await evalPage('document.body.innerText.slice(-2200)')));
      assert.equal(readFileSync(path).subarray(0, 4).toString('hex'), '504b0304');
    }

    for (const [width, dark] of [1366, 768, 375].flatMap((width) => [
      [width, false],
      [width, true],
    ])) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 500,
      });
      await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      await send('Page.navigate', { url: url(dark ? { dark: '1' } : {}) });
      await wait(
        `!${button('Descargar rotulado')}?.disabled && [...document.querySelectorAll('legend')].filter(e=>/^Horario [12]$/.test(e.textContent)).length === 2`,
      );
      assert.equal(await evalPage('document.documentElement.scrollWidth <= innerWidth'), true);
      assert.deepEqual(
        await evalPage(
          '[...document.querySelectorAll("legend")].map(e=>e.textContent).filter(t=>/^Horario [12]$/.test(t))',
        ),
        ['Horario 1', 'Horario 2'],
      );
      assert.equal(await evalPage('document.body.innerText.includes("PRESENCIAL · 135 minutos")'), true);
      assert.equal(
        await evalPage(
          '/Actividad desarrollada|Observación de la clase|Enlaces relevantes|Solucionarios/.test(document.body.innerText)',
        ),
        false,
      );
      assert.equal(await evalPage('!!document.querySelector("input[type=checkbox]")'), true);
      assert.equal(
        await evalPage(`getComputedStyle(${nav}).backgroundColor`),
        dark ? 'rgb(17, 26, 39)' : 'rgb(255, 255, 255)',
      );
      assert.equal(await evalPage(`getComputedStyle(${nav}).backgroundImage`), 'none');
      assert.equal(await evalPage(`getComputedStyle(${nav}).position`), 'sticky');
      assert.equal(await evalPage(`${sectionTitle}.textContent`), 'Datos generales');
      assert.ok(
        await evalPage(`${save}.getBoundingClientRect().right <= ${sectionTitle}.getBoundingClientRect().left`),
      );

      for (const [id, title] of [
        ['planning', 'Horarios'],
        ['sessions', 'Sesiones registradas'],
        ['complement', 'Información complementaria'],
        ['academic', 'Calificaciones y asistencias'],
        ['review', 'Revisión y documentos'],
      ]) {
        await selectSection(id, title);
      }
      await wait(`(() => {
        const bar = ${nav};
        let parent = bar.parentElement;
        while (parent && parent !== document.scrollingElement) {
          if (/^(auto|scroll|overlay)$/.test(getComputedStyle(parent).overflowY)) break;
          parent = parent.parentElement;
        }
        const top = parent && parent !== document.scrollingElement
          ? parent.getBoundingClientRect().top + parent.clientTop : 0;
        return Math.abs(bar.getBoundingClientRect().top - top) < 2;
      })()`);
      assert.equal(await evalPage(`${nav}.querySelectorAll('button.MuiButton-containedPrimary').length`), 1);
      if ((width === 1366 && !dark) || (width === 375 && dark)) {
        const { data } = await send('Page.captureScreenshot', { format: 'png' });

        writeFileSync(join(output, `informe-${width}-${dark ? 'oscuro' : 'claro'}.png`), Buffer.from(data, 'base64'));
      }
      await selectSection('general', 'Datos generales');
    }
    await send('Emulation.setDeviceMetricsOverride', { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
    await send('Page.navigate', { url: url() });
    await wait(
      `!location.search.includes('dark=') && ${button('Descargar rotulado')} && !${button('Descargar rotulado')}.disabled`,
    );

    const controls = await evalPage(`[...document.querySelectorAll('fieldset')].filter(
      e => /^Horario [12]$/.test(e.querySelector('legend')?.textContent)).map(e =>
      [e.querySelectorAll('[role="combobox"]').length, e.querySelectorAll('label').length])`);
    assert.deepEqual(controls, [
      [2, 2],
      [2, 2],
    ]);
    const available = () =>
      evalPage(`[...document.querySelectorAll('[role="option"][data-value]:not([data-value=""])')]
        .map(e => [e.getAttribute('data-value'), e.textContent])`);
    const options = { headers: { Authorization: 'Bearer ' + token } };
    const updates = () =>
      responses.filter(
        ({ route, status }) => status !== 204 && route.endsWith('/draft') && route.includes('/contexts/1/'),
      );
    const previousUpdateCount = updates().length;
    const opened = (await (await fetch(api + '/api/reports/contexts/1', options)).json()).data;
    await type('Nombre del docente', '   Docente Sintético actualizado   ');
    await evalPage(`${save}.click(); ${save}.click()`);
    await wait(`${nav}.innerText.includes("Todos los cambios están guardados.")`);
    const teacherValue =
      '[...document.querySelectorAll("label")].find(x => x.textContent === "Nombre del docente").control.value';
    assert.equal(await evalPage(teacherValue), 'Docente Sintético actualizado');
    assert.equal(updates().length, previousUpdateCount + 1);
    assert.equal(updates().at(-1).status, 200);
    await selectSection('planning', 'Horarios');
    await type('Observaciones sobre el cumplimiento de la planificación', 'Nota guardada desde Horarios');
    await evalPage(`${save}.click()`);
    await wait(`${nav}.innerText.includes("Todos los cambios están guardados.")`);
    await send('Page.reload');
    await wait(`${sectionTitle}?.textContent === 'Datos generales'`);
    assert.equal(await evalPage(teacherValue), 'Docente Sintético actualizado');
    const confirmed = await (await fetch(api + '/api/reports/contexts/1', options)).json();
    assert.equal(confirmed.data.draft.data.fields.planningNotes, 'Nota guardada desde Horarios');
    assert.equal(confirmed.data.draft.data.fields.plannedClasses, 16);
    const sequentialPatches = sentPatches.slice(0, 2);
    const contextKey = opened.academic.context.contextKey;
    assert.deepEqual(sequentialPatches, [
      { contextKey, version: opened.draft.version },
      { contextKey, version: opened.draft.version + 1 },
    ]);
    assert.equal(confirmed.data.draft.version, opened.draft.version + 2);
    await openSelect('Día de la semana del horario 1');
    assert.deepEqual(
      (await available()).map(([, label]) => label),
      ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
    );
    await choose('Martes');
    await openSelect('Franja horaria del horario 1');
    assert.deepEqual(await available(), [
      ['1', '07:45 - 10:00'],
      ['2', '10:00 - 12:15'],
      ['3', '14:00 - 16:15'],
      ['4', '16:15 - 18:30'],
      ['5', '18:30 - 20:45'],
    ]);
    await choose('07:45 - 10:00');
    await openSelect('Día de la semana del horario 2');
    await choose('Martes');
    await openSelect('Franja horaria del horario 2');
    assert.equal(await evalPage(`${option('07:45 - 10:00')}.getAttribute('aria-disabled')`), 'true');
    await choose('10:00 - 12:15');
    const schedules = [
      { day: 'TUE', start: '07:45', end: '10:00', room: 'Aula sintética 1' },
      { day: 'TUE', start: '10:00', end: '12:15', room: 'Aula sintética 2' },
    ];
    for (let attempt = 0; attempt < 50; attempt++) {
      const workspace = await (await fetch(api + '/api/reports/contexts/1', options)).json();
      if (workspace.data.draft?.data.fields.schedules?.[1]?.end === '12:15') break;
      await delay(100);
    }
    const reloaded = await (await fetch(api + '/api/reports/contexts/1', options)).json();
    assert.deepEqual(reloaded.data.draft.data.fields.schedules, schedules);
    await send('Page.reload');
    await wait(`${select('Franja horaria del horario 2')}?.textContent === '10:00 - 12:15'`);
    assert.equal(await evalPage(`${select('Franja horaria del horario 1')}.textContent`), '07:45 - 10:00');

    await type('Fecha de presentación o entrega', '27/11/2026');
    await type('Destinatario de la carta', 'Dra. Ana Prueba');
    await type('Cargo del destinatario de la carta', 'Dirección sintética');
    await wait(`${button('Descargar carta')} && !${button('Descargar carta')}.disabled`);
    await evalPage(`${button('Descargar rotulado')}.focus()`);
    await wait('document.activeElement?.textContent.includes("Descargar rotulado")');
    await evalPage(`${button('Descargar rotulado')}.click()`);
    await wait('document.body.innerText.includes("Descarga iniciada")');
    await waitFile('Rotulado_MAT_G1_I-2026.docx');
    await evalPage(`${button('Descargar carta')}.click()`);
    await waitFile('Carta_Presentacion_MAT_G1_I-2026.docx');

    for (const [caption, filename] of [
      ['Descargar informe DSA', 'Informe_DSA_MAT_G1_I-2026.docx'],
      ['Descargar informe final', 'Informe_Final_Auxiliatura_MAT_G1_I-2026.docx'],
    ]) {
      await wait(`${button(caption)} && !${button(caption)}.disabled`);
      await evalPage(`${button(caption)}.focus()`);
      await evalPage(`${button(caption)}.click()`);
      await waitFile(filename);
    }
    await wait(`${button('Descargar todos los informes')} && !${button('Descargar todos los informes')}.disabled`);
    await evalPage(`${button('Descargar todos los informes')}.click()`);
    await waitFile('Informes_Auxiliatura_MAT_G1_I-2026.zip');
    const downloads = [];
    for (const [type, filename] of [
      ['rotulado', 'Rotulado_MAT_G1_I-2026.docx'],
      ['carta', 'Carta_Presentacion_MAT_G1_I-2026.docx'],
      ['dsa', 'Informe_DSA_MAT_G1_I-2026.docx'],
      ['final', 'Informe_Final_Auxiliatura_MAT_G1_I-2026.docx'],
      ['all', 'Informes_Auxiliatura_MAT_G1_I-2026.zip'],
    ]) {
      const media =
        type === 'all' ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

      const download = responses.find(
        ({ route, status, mimeType, contentType }) =>
          route.endsWith('/documents/' + type) &&
          status === 200 &&
          mimeType === media &&
          (type === 'all' || contentType === media + '; charset=binary'),
      );
      assert.ok(download, type);
      assert.equal(download.filename, filename);
      assert.equal(download.contextKey, contextKey);
      downloads.push(download);
    }

    const saved = await (await fetch(api + '/api/reports/contexts/1', options)).json();
    assert.ok(downloads.every(({ version }) => Number(version) === saved.data.draft.version));
    assert.equal(saved.data.draft.data.fields.deliveryDate, '2026-11-27');
    assert.equal(saved.data.draft.data.fields.recipient, 'Dra. Ana Prueba');
    assert.equal(saved.data.draft.data.fields.teacherName, 'Docente Sintético actualizado');
    const old = new URLSearchParams({
      contextKey: saved.data.academic.context.contextKey,
      version: saved.data.draft.version - 1,
    });
    const stale = await fetch(api + '/api/reports/contexts/1/documents/carta?' + old, options);
    const { code, message } = await stale.json();
    assert.equal(stale.status, 409);
    assert.equal(code, 'REPORT_DOCUMENT_STALE');
    const change = await fetch(api + '/api/reports/contexts/1/draft', {
      method: 'PATCH',
      headers: { ...options.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contextKey: saved.data.academic.context.contextKey,
        version: saved.data.draft.version,
        fields: { planningNotes: 'Actualización desde otra pestaña' },
      }),
    });
    assert.equal(change.status, 200);
    assert.equal((await fetch(api + '/api/reports/contexts/4/documents/rotulado?' + old, options)).status, 403);
    await evalPage(
      `history.pushState({}, '', ${JSON.stringify(url({ enrollment: '2' }))}); dispatchEvent(new PopStateEvent('popstate'))`,
    );
    await wait('document.body.innerText.includes("II/2026")');
    await evalPage(`history.pushState({}, '', ${JSON.stringify(url())}); dispatchEvent(new PopStateEvent('popstate'))`);
    await wait(
      `document.body.innerText.includes(" · I/2026") && (${teacherValue}) === "Docente Sintético actualizado"`,
    );
    await send('Page.navigate', { url: url({ enrollment: '4' }) });
    await wait('document.body.innerText.includes("No se pudo abrir el informe")');
    writeFileSync(
      join(output, 'report-http-evidence.json'),
      JSON.stringify(
        {
          sequentialPatches,
          confirmedVersion: confirmed.data.draft.version,
          downloads,
          staleDownload: { version: old.get('version'), status: stale.status, code, message },
        },
        null,
        2,
      ),
    );
    console.log('REPORT-ZIP browser: four DOCX plus ZIP downloaded, persisted draft and denied access');
  } finally {
    ws?.close();
    edge?.kill();
    server?.kill();
    await delay(400);
    if (temp.startsWith(app + sep) && basename(temp).startsWith('report3-edge-')) {
      try {
        rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
      } catch {
        console.warn('Edge still holds a temporary file');
      }
    }
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
