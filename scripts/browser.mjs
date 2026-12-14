import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import { chromium } from 'playwright-core';
import { LIONS } from '../src/game/board.ts';
import { setup } from '../src/game/rules.ts';

const managed = !process.env.REGALIA_TEST_URL;
const port = process.env.REGALIA_TEST_PORT || '4177';
const base = process.env.REGALIA_TEST_URL || 'http://127.0.0.1:' + port + '/regalia/';
const server = managed ? spawn(process.execPath, ['--disable-warning=ExperimentalWarning', 'scripts/play.ts'], {
  env: { ...process.env, PORT: port, PREVIEW_PREFIX: '/regalia', DATABASE_PATH: ':memory:' },
  stdio: ['ignore', 'pipe', 'inherit'],
}) : null;
if (server) {
  const running = new Promise(resolve => server.stdout.once('data', resolve));
  const stopped = once(server, 'exit').then(([code]) => { throw new Error('Preview server exited during startup: ' + code); });
  await Promise.race([running, stopped]);
}
const screenshots = process.env.REGALIA_SCREENSHOTS;
if (screenshots) await mkdir(screenshots, { recursive: true });
const browser = await chromium.launch({ executablePath: process.env.CHROME_EXECUTABLE || undefined, headless: true });
const errors = [];
const recorder = page => page.on('pageerror', error => errors.push(error.message));
const title = text => ({ name: text, exact: true });
const shown = locator => locator.waitFor({ state: 'visible', timeout: 12000 });
const saved = async (page, name) => { if (screenshots) await page.screenshot({ path: screenshots + '/' + name + '.png', fullPage: true, animations: 'disabled' }); };
const button = (page, label) => page.getByRole('button', title(label));
const to = (page, space) => page.locator('[data-space="' + space + '"]');
async function tapSpace(page, space, x, y) {
  await to(page, space).scrollIntoViewIfNeeded();
  const point = await to(page, space).evaluate((element, coord) => {
    const matrix = element.ownerSVGElement.getScreenCTM();
    return new DOMPoint(...coord).matrixTransform(matrix).toJSON();
  }, [x, y]);
  await page.touchscreen.tap(point.x, point.y);
}
const set = async (page, buttonLabel) => { await button(page, buttonLabel).click(); };
const reachedTurn = (page, turn) => page.waitForFunction(expected => {
  const shownTurn = document.querySelector('.turn-number')?.textContent?.match(/^TURN (\d+)$/);
  return Number(shownTurn?.[1]) >= expected || !!document.querySelector('.result-card');
}, turn);
const picker = page => page.getByRole('region', title('Choose your pawn'));
const selectIdentity = async page => {
  const cards = picker(page);
  await shown(cards);
  await shown(page.locator('.game-board'));
  assert.equal(await page.locator('dialog[open]').count(), 0);
  assert.equal(await cards.locator('.card-quarry .pawn-badge').count(), 9);
  const pawn = await cards.locator('.identity-card strong').first().textContent();
  await cards.locator('.identity-card').first().click();
  await shown(page.locator('.board-token.selected[data-pawn="' + pawn + '"]'));
  await shown(page.locator('.queue-tile.is-preview[data-tile="' + pawn + '"]'));
  await set(page, 'Choose ' + pawn);
  return pawn;
};
const overflow = page => page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
const chooseMove = async page => {
  await page.locator('.queue-tile[aria-disabled="false"]').first().click();
  const destination = page.locator('.board-space').filter({ has: page.locator('.destination') }).first();
  await shown(destination);
  await destination.press('Enter');
};
try {
  for (const width of [320, 375, 390, 430, 768, 1440]) {
    const context = await browser.newContext({ viewport: { width, height: width <= 430 ? 812 : 1000 }, hasTouch: true, reducedMotion: 'reduce' });
    const page = await context.newPage();
    recorder(page);
    const response = await page.goto(base);
    assert.equal(response.status(), 200);
    await shown(page.getByRole('heading', title('Regalia')));
    assert.equal(await page.locator('.game-board > circle').count(), 0, 'The outside board rim has no decorative ring');
    assert.equal(await page.locator('html').getAttribute('data-theme'), 'dark');
    assert.equal(await page.locator('html').getAttribute('data-highlights'), 'fill');
    assert.equal(await page.locator('.board-space').count(), 30);
    assert.equal(await overflow(page), false, 'Home overflow at ' + width);
    if (width === 1440) await saved(page, 'desktop');
    await set(page, 'Start tutorial');
    assert.equal(await overflow(page), false, 'Game overflow at ' + width);
    assert.equal(await page.locator('.queue-tile').count(), 8);
    assert.ok((await page.locator('.queue-tile').first().boundingBox()).height >= 44);
    if (width <= 430) await tapSpace(page, 'l0', 399, 121);
    else await to(page, 'l0').press('Enter');
    await shown(page.locator('.selection-halo'));
    assert.equal(await page.locator('.destination').count(), 3);
    if (width === 375) await saved(page, 'mobile');
    if (width <= 430) await tapSpace(page, 'nwGate', 453, 245);
    else await to(page, 'nwGate').press('Enter');
    await shown(button(page, 'Next lesson'));
    assert.equal(await page.locator('[data-tile="Wizard"]').getAttribute('aria-label').then(label => label.startsWith('8. ')), true);
    if (width === 375) {
      await set(page, 'Next lesson');
      await page.locator('[data-tile="Demon"]').click({ force: true });
      await shown(page.getByText('This action tile is currently locked.', { exact: true }));
      await tapSpace(page, 'innerNW', 449, 489);
      await shown(page.locator('.target-ring'));
      await tapSpace(page, 'innerN', 630, 427);
      await shown(button(page, 'Next lesson'));
      await set(page, 'Next lesson');
      await tapSpace(page, 'innerNW', 449, 489);
      assert.equal(await page.locator('.queue-tile.is-choice').count(), 2);
      assert.equal(await page.locator('.destination.preview').count(), await page.locator('.destination').count());
      assert.ok(await page.locator('.destination.preview').count() > 0, 'Show possible destinations before a tile is chosen');
      assert.equal(await page.locator('.queue-tile[aria-pressed="true"]').count(), 0, 'Choosing a pawn must preserve multiple tile options');
      await page.locator('[data-tile="Priestess"]').click();
      await shown(page.locator('.destination').first());
      await tapSpace(page, 'innerN', 630, 427);
      await set(page, 'Next lesson');
      await tapSpace(page, 'innerNW', 449, 489);
      await shown(page.locator('.destination.claim'));
      await tapSpace(page, 'regalia', 630, 589);
      await shown(button(page, 'Finish tutorial'));
      await set(page, 'Finish tutorial');
    }
    await context.close();
    console.log('Responsive tutorial interactions passed at ' + width + ' px.');
  }

  const priestessGame = setup();
  const order = ['Archer', 'Jester', 'Priestess', 'King', 'Demon', 'Knight', 'Wizard', 'Assassin'];
  const captured = ['Jester', 'King', 'Knight'];
  priestessGame.board = {
    ...priestessGame.board, phase: 'playing', number: 11,
    positions: { Archer: 'l5', Jester: null, Priestess: 'north', King: null, Demon: 'nwGate', Knight: null, Wizard: 'eCourt', Assassin: 'eGate' },
    queue: order.map(id => ({ id, neutral: captured.includes(id) })), closed: LIONS.filter(space => space !== 'l5'), captured,
  };
  priestessGame.seats = [{ hand: ['Assassin', 'King', 'Knight'], chosen: 'Assassin' }, { hand: ['Wizard', 'Archer', 'Demon'], chosen: 'Wizard' }];
  const choiceContext = await browser.newContext({ viewport: { width: 1440, height: 930 }, reducedMotion: 'no-preference' });
  const choicePage = await choiceContext.newPage();
  recorder(choicePage);
  await choicePage.goto(base);
  await choicePage.evaluate(save => {
    localStorage.setItem('regalia-saves-v1', JSON.stringify(save));
    localStorage.setItem('regalia-settings-v1', JSON.stringify({ appearanceVersion: 2, theme: 'dark', highlights: 'outline' }));
  }, { solo: { game: priestessGame, level: 'Medium' } });
  await choicePage.reload();
  await set(choicePage, 'Settings');
  assert.equal(await choicePage.getByLabel('Move highlights').inputValue(), 'fill');
  await choicePage.getByLabel('Move highlights').selectOption('outline');
  await choicePage.reload();
  await set(choicePage, 'Computer · Turn 11');
  assert.equal(await choicePage.locator('html').getAttribute('data-highlights'), 'outline');
  assert.equal(await choicePage.locator('.board-token').evaluateAll(nodes => new Set(nodes.map(node => getComputedStyle(node.querySelector('.token-disc')).fill)).size), 5);
  assert.deepEqual(await choicePage.locator('.tile-index').allTextContents(), ['1','2','3','4','5','6','7','8']);
  assert.deepEqual(await choicePage.locator('[data-tile="Jester"] .capability').allTextContents(), ['Capture', 'Regalia']);
  assert.equal(await choicePage.locator('[data-tile="Jester"] .pawn-badge').getAttribute('data-pawn'), 'Priestess');
  await to(choicePage, 'north').press('Enter');
  assert.deepEqual(await choicePage.locator('.queue-tile.is-choice').evaluateAll(nodes => nodes.map(node => node.dataset.tile)), ['Jester', 'Priestess']);
  assert.equal(await choicePage.locator('.queue-instruction').count(), 0, 'Save the longer prompt for a tapped destination');
  assert.deepEqual(await choicePage.locator('.board-space:has(.destination.preview)').evaluateAll(nodes => nodes.map(node => node.dataset.space).sort()), ['neGate', 'northBridge', 'nwGate']);
  assert.equal(await choicePage.locator('.selection-halo, .destination').evaluateAll(nodes => nodes.reduce((sum, node) => sum + node.getAnimations({ subtree: true }).length, 0)), 0);
  assert.equal(await choicePage.locator('[data-tile="Jester"]').evaluate(node => getComputedStyle(node, '::after').animationName), 'tile-glow');
  await to(choicePage, 'northBridge').press('Enter');
  await shown(choicePage.getByText('Use the Priestess tile or a highlighted Neutral Tile for this move.', { exact: true }));
  const intentBorder = choicePage.locator('.destination.preview.intended .destination-field');
  assert.equal(await intentBorder.getAttribute('mask'), 'url(#inset-northBridge)');
  assert.notEqual(await intentBorder.evaluate(node => getComputedStyle(node).strokeDasharray), 'none');
  await saved(choicePage, 'action-choice');
  await to(choicePage, 'nwGate').press('Enter');
  await shown(choicePage.getByText('Use a highlighted Neutral Tile for this move.', { exact: true }));
  assert.deepEqual(await choicePage.locator('.queue-tile.is-choice').evaluateAll(nodes => nodes.map(node => node.dataset.tile)), ['Jester']);
  assert.equal(await choicePage.locator('.turn-number').textContent(), 'TURN 11');
  await choicePage.locator('[data-tile="Jester"]').click();
  await shown(choicePage.locator('.destination.capture:not(.preview)'));
  assert.equal(await choicePage.locator('.queue-instruction').count(), 0);
  assert.equal(await choicePage.locator('.destination.intended .destination-field').evaluate(node => getComputedStyle(node).strokeDasharray), 'none');
  await shown(choicePage.getByText('Tap the marked destination again to move.', { exact: true }));
  assert.equal(await choicePage.locator('.turn-number').textContent(), 'TURN 11');
  const legalStyle = await choicePage.locator('.destination.capture polygon').evaluate(node => getComputedStyle(node).stroke);
  await set(choicePage, 'Show Quarry');
  assert.equal(await choicePage.locator('.identity-ring.chosen').count(), 1);
  assert.equal(await choicePage.locator('.identity-ring.quarry').count(), 1, 'Only surviving Quarry get markers');
  const quarryStyle = await choicePage.locator('.identity-ring.quarry').evaluate(node => getComputedStyle(node).stroke);
  await set(choicePage, 'Settings');
  await choicePage.getByRole('checkbox', title('Red–green colorblind mode')).check();
  await choicePage.getByLabel('Appearance').selectOption('light');
  await choicePage.getByRole('checkbox', title('Monochrome pawns')).check();
  await set(choicePage, 'Close dialog');
  assert.equal(await choicePage.locator('.board-token').evaluateAll(nodes => new Set(nodes.map(node => getComputedStyle(node.querySelector('.token-disc')).fill)).size), 1);
  assert.notEqual(await choicePage.locator('.destination.capture polygon').evaluate(node => getComputedStyle(node).stroke), legalStyle);
  assert.notEqual(await choicePage.locator('.identity-ring.quarry').evaluate(node => getComputedStyle(node).stroke), quarryStyle);
  assert.notEqual(await choicePage.locator('.identity-ring.quarry').evaluate(node => getComputedStyle(node).strokeDasharray), 'none');
  await set(choicePage, 'Settings');
  await choicePage.getByLabel('Move highlights').selectOption('fill');
  await set(choicePage, 'Close dialog');
  assert.equal(await choicePage.locator('.destination.capture polygon').evaluate(node => getComputedStyle(node).stroke), 'none');
  assert.equal(await choicePage.locator('.destination.capture polygon').evaluate(node => getComputedStyle(node).fill === 'none'), false);
  await shown(choicePage.locator('.destination.quiet .destination-state').first());
  assert.equal(await choicePage.locator('.destination.quiet .destination-state').first().evaluate(node => getComputedStyle(node).strokeDasharray), 'none');
  await choicePage.locator('[data-tile="Jester"]').click();
  await to(choicePage, 'north').press('Enter');
  assert.notEqual(await choicePage.locator('.destination.quiet .destination-state').first().evaluate(node => getComputedStyle(node).strokeDasharray), 'none');
  await saved(choicePage, 'action-choice-fill');
  await set(choicePage, 'Conceal');
  assert.equal(await choicePage.locator('.identity-ring').count(), 0);
  await set(choicePage, 'Reveal');
  assert.equal(await choicePage.locator('.identity-ring').count(), 0);
  await choicePage.reload();
  assert.equal(await choicePage.locator('html').getAttribute('data-pawns'), 'mono');
  assert.equal(await choicePage.locator('html').getAttribute('data-theme'), 'light');
  assert.equal(await choicePage.locator('html').getAttribute('data-colorblind'), 'on');
  assert.equal(await choicePage.locator('html').getAttribute('data-highlights'), 'fill');
  await choiceContext.close();
  console.log('Priestess tile prompts, inset outlines, fill preference and board accessibility passed.');

  const localContext = await browser.newContext({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
  const local = await localContext.newPage();
  recorder(local);
  await local.goto(base);
  await set(local, 'Start tutorial');
  await to(local, 'l0').press('Enter');
  await to(local, 'nwGate').press('Enter');
  await shown(button(local, 'Next lesson'));
  await set(local, 'Exit tutorial');
  await local.getByRole('button', { name: /Local multiplayer/ }).click();
  await set(local, 'I’m Player 1');
  const firstPawn = await selectIdentity(local);
  await set(local, 'I’m Player 2');
  const secondPawn = await selectIdentity(local);
  assert.notEqual(firstPawn, secondPawn);
  await set(local, 'I’m Player 1');
  await shown(local.getByRole('heading', title(firstPawn)));
  await set(local, 'Show Quarry');
  assert.equal(await local.locator('.identity-ring').count(), 4);
  await chooseMove(local);
  await shown(local.getByRole('dialog', title('Pass to Player 2')));
  assert.equal(await local.locator('.identity-ring').count(), 0);
  assert.equal(await local.getByRole('heading', title(firstPawn)).count(), 0);
  await set(local, 'Save and exit');
  await local.getByRole('button', { name: /Local · Turn 2/ }).click();
  await set(local, 'I’m Player 2');
  await shown(local.getByRole('heading', title(secondPawn)));
  await set(local, 'Conceal');
  assert.equal(await local.getByRole('heading', title(secondPawn)).count(), 0);
  await set(local, 'Reveal');
  await set(local, 'Resign');
  await set(local, 'Resign match');
  await shown(button(local, 'Rematch'));
  await localContext.close();
  console.log('Tutorial exit into a playable match, pass-and-play privacy, save, resume and resignation passed.');

  const solo = await browser.newPage({ viewport: { width: 430, height: 860 }, reducedMotion: 'reduce' });
  recorder(solo);
  await solo.goto(base);
  await set(solo, 'Expert');
  await set(solo, 'Play computer');
  await shown(picker(solo));
  await solo.locator('.identity-card').first().click();
  await saved(solo, 'identity-choice');
  await selectIdentity(solo);
  await shown(solo.getByText('Your turn', { exact: true }));
  await chooseMove(solo);
  await reachedTurn(solo, 3);
  await set(solo, 'History');
  assert.equal(await solo.locator('.move-history li').count(), 2);
  await set(solo, 'Close dialog');
  await set(solo, 'Play menu');
  await solo.getByRole('button', { name: /Watch the computer/ }).click();
  await set(solo, 'Pause');
  await shown(button(solo, 'Single turn'));
  await reachedTurn(solo, 1);
  await set(solo, 'Single turn');
  await reachedTurn(solo, 2);
  await solo.close();
  console.log('Expert Worker, history, and computer-vs-computer single step passed.');

  const contexts = await Promise.all([browser.newContext(), browser.newContext()]);
  const [host, guest] = await Promise.all(contexts.map(context => context.newPage()));
  recorder(host);
  recorder(guest);
  await Promise.all([host.goto(base), guest.goto(base)]);
  await host.getByRole('button', { name: /Play online/ }).click();
  await set(host, 'Create a room');
  const hostPawn = await selectIdentity(host);
  const code = await host.locator('.room-strip strong').innerText();
  await guest.getByRole('button', { name: /Play online/ }).click();
  await guest.getByLabel('Private room code').fill(code);
  await set(guest, 'Join room');
  const guestPawn = await selectIdentity(guest);
  assert.notEqual(hostPawn, guestPawn);
  await shown(host.getByText('Your turn', { exact: true }));
  await set(host, 'Show Quarry');
  assert.equal(await host.locator('.identity-ring.chosen').count(), 1);
  assert.equal(await guest.locator('.identity-ring').count(), 0);
  await chooseMove(host);
  await shown(guest.getByText('Your turn', { exact: true }));
  await guest.reload();
  await guest.getByRole('button', { name: /Reconnect to room/ }).click();
  await shown(guest.getByText('Your turn', { exact: true }));
  await set(host, 'Resign');
  await set(host, 'Resign match');
  await shown(button(guest, 'Rematch'));
  await Promise.all([set(host, 'Rematch'), set(guest, 'Rematch')]);
  await Promise.all([shown(picker(host)), shown(picker(guest))]);
  await Promise.all(contexts.map(context => context.close()));
  console.log('Two browser sessions synchronized a private room, reconnected, and rematched.');

  const pwaContext = await browser.newContext();
  const pwa = await pwaContext.newPage();
  recorder(pwa);
  await pwa.goto(base);
  await pwa.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 12000 });
  const manifest = await pwa.request.get(new URL('manifest.webmanifest', base).href);
  assert.equal(manifest.status(), 200);
  assert.equal((await manifest.json()).display, 'standalone');
  await pwaContext.setOffline(true);
  try {
    await pwa.reload();
    await shown(button(pwa, 'Start tutorial'));
  } catch (error) {
    console.error('Offline page:', pwa.url(), (await pwa.locator('body').innerText()).slice(0, 400));
    throw error;
  }
  await set(pwa, 'Start tutorial');
  await shown(pwa.getByRole('heading', title('Guided tutorial')));
  await set(pwa, 'Play menu');
  await set(pwa, 'Play computer');
  await selectIdentity(pwa);
  await shown(pwa.getByText('Your turn', { exact: true }));
  await pwaContext.close();
  assert.deepEqual(errors, []);
  console.log('Production subpath, offline PWA and browser error checks passed.');
} finally {
  await browser.close();
  server?.kill();
}





