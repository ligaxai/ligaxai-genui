import assert from 'node:assert/strict';
import { describe, test } from 'vitest';

import { ExprError, LIMITS, type Value } from '../src/expr/ast';
import { compile, evaluate, tryEvaluate } from '../src/expr/evaluate';
import { payment } from '../src/expr/functions';
import { parseExpression } from '../src/expr/parse';

const env =
  (values: Record<string, Value>) =>
  (name: string): Value | undefined =>
    Object.prototype.hasOwnProperty.call(values, name) ? values[name] : undefined;

const run = (source: string, values: Record<string, Value> = {}) => evaluate(source, env(values));
const close = (actual: Value, expected: number, digits = 2) =>
  assert.ok(
    typeof actual === 'number' && Math.abs(actual - expected) < 10 ** -digits,
    `${actual} ≈ ${expected}`,
  );

describe('arithmetic and precedence', () => {
  test('operator precedence follows mathematics', () => {
    assert.equal(run('1 + 2 * 3'), 7);
    assert.equal(run('(1 + 2) * 3'), 9);
    assert.equal(run('2 ^ 3 ^ 2'), 512, '^ is right-associative');
    assert.equal(run('-2 ^ 2'), -4, 'unary minus binds looser than ^');
    assert.equal(run('10 - 4 - 3'), 3, 'minus is left-associative');
    assert.equal(run('7 % 4'), 3);
    assert.equal(run('1e3 + .5'), 1000.5);
  });

  test('comparison, logic and the ternary', () => {
    assert.equal(run('3 > 2 && 2 >= 2'), true);
    assert.equal(run('1 > 2 || !false'), true);
    assert.equal(run('score < minScore ? "fail" : "pass"', { score: 590, minScore: 640 }), 'fail');
    assert.equal(
      run('a ? 1 : b ? 2 : 3', { a: false, b: true }),
      2,
      'ternary is right-associative',
    );
    assert.equal(run('x and y or not z', { x: true, y: false, z: false }), true, 'word operators');
  });

  test('&& short-circuits so a guarded division is safe', () => {
    assert.equal(run('x > 0 && y / x > 2', { x: 0, y: 5 }), false);
  });

  test('string concatenation and equality that forgives a number held as text', () => {
    assert.equal(run('"EMI: " + 5'), 'EMI: 5');
    assert.equal(run('choice == 2', { choice: '2' }), true);
    assert.equal(run('"b" > "a"'), true);
  });

  test('arrays', () => {
    assert.deepEqual(run('[1, 2, a]', { a: 3 }), [1, 2, 3]);
    assert.equal(run('sum([1, 2, 3]) + sum(4, 5)'), 15);
    assert.equal(run('len(range(1, 12))'), 12, 'range includes its end');
  });
});

describe('forgiving where models are predictably loose', () => {
  test('=== and !== mean == and != (JavaScript habit)', () => {
    assert.equal(run('collateral === 0 || ltv <= 80', { collateral: 0, ltv: 95 }), true);
    assert.equal(run('a !== b', { a: 1, b: 2 }), true);
    assert.equal(run('"2" === 2'), true);
  });
  test('state. and derived. before a name mean the name (GPT 6 Luna on dev)', () => {
    assert.equal(run('state.loan/state.homeValue*100', { loan: 360000, homeValue: 450000 }), 80);
    assert.equal(run("if(!derived.ready,'wait','go')", { ready: true }), 'go');
    // Only those namespaces: any other property access is still refused.
    assert.throws(() => parseExpression('loan.amount'), /Property access/);
    assert.throws(() => parseExpression('state.constructor.name'), /Property access/);
  });
});

describe('finance follows Excel, with a positive payment', () => {
  test('PMT: 200,000 at 6.5% a year over 30 years is 1,264.14 a month', () => {
    close(run('pmt(0.065/12, 360, 200000)'), 1264.14);
  });

  test('PMT: the underwriting lab case — ₹6,00,000 at 14% over 48 months is ₹16,396', () => {
    close(
      run('pmt(rate/1200, months, loan)', {
        rate: 14,
        months: 48,
        loan: 600000,
      }),
      16395.81,
      1,
    );
  });

  test('PMT at zero interest is principal over periods', () => {
    assert.equal(payment(0, 10, 1000), 100);
  });

  test('PV inverts PMT, FV of savings, NPER of a loan', () => {
    close(run('pv(0.065/12, 360, 1264.136)'), 200000, 0);
    // 100 a month for 10 years at 5% a year (Excel FV(0.05/12,120,-100) = 15,528.23).
    close(run('fv(0.05/12, 120, 100)'), 15528.23);
    close(run('nper(0.065/12, 1264.136, 200000)'), 360, 1);
    assert.ok(
      Number.isNaN(run('nper(0.1, 1, 1000)') as number),
      'a payment below the interest never repays',
    );
  });

  test('NPV discounts from the first period, as Excel does', () => {
    // Excel NPV(10%, -10000, 3000, 4200, 6800) = 1,188.44
    close(run('npv(0.1, [-10000, 3000, 4200, 6800])'), 1188.44);
    close(run('npv(0.1, -10000, 3000, 4200, 6800)'), 1188.44);
  });

  test('balance runs from the principal to zero', () => {
    const balances = run('balance(100000, 0.01, 12)') as number[];
    assert.equal(balances.length, 13);
    assert.equal(balances[0], 100000);
    close(balances[12], 0);
    assert.ok(balances.every((b, i) => i === 0 || b < balances[i - 1]));
  });

  test('round is half away from zero', () => {
    assert.equal(run('round(2.5)'), 3);
    assert.equal(run('round(-2.5)'), -3);
    assert.equal(run('round(26.449, 1)'), 26.4);
  });
});

describe('safety', () => {
  test('nothing reaches past the values it was handed', () => {
    for (const name of [
      'constructor',
      '__proto__',
      'toString',
      'hasOwnProperty',
      'globalThis',
      'process',
      'window',
    ]) {
      assert.throws(() => run(name), ExprError, name);
      assert.throws(() => run(`${name}(1)`), ExprError, `${name}()`);
    }
  });

  test('property access, assignment and statements are not part of the language', () => {
    assert.throws(() => parseExpression('a.b'), /Property access/);
    assert.throws(() => parseExpression('a = 1'), /'=='/);
    assert.throws(() => parseExpression('a; b'), ExprError);
    assert.throws(() => parseExpression('a[0]'), ExprError);
  });

  test('limits: length, depth and steps', () => {
    assert.throws(() => parseExpression('1+'.repeat(LIMITS.maxLength)), /longer than/);
    assert.throws(
      () => parseExpression('('.repeat(40) + '1' + ')'.repeat(40)),
      /nested too deeply/,
    );
    assert.throws(
      () =>
        run(
          'sum(range(1, 2000)) + sum(range(1, 2000)) + sum(range(1, 2000)) + sum(range(1, 2000))',
        ),
      /too many steps/,
    );
    assert.throws(() => run('range(0, 5000)'), /at most/);
  });

  test('errors carry a message a model can act on', () => {
    assert.match(tryEvaluate('pmt(1)', env({})).error ?? '', /pmt takes 3–5 arguments/);
    assert.match(tryEvaluate('emi * 2', env({})).error ?? '', /Unknown name 'emi'/);
    assert.match(tryEvaluate('foo(1)', env({})).error ?? '', /Unknown function 'foo'/);
  });

  test('a compile error is cached and rethrown, not reparsed', () => {
    assert.throws(() => compile('1 +'), ExprError);
    assert.throws(() => compile('1 +'), ExprError);
  });

  test('fuzz: random input never throws anything but ExprError', () => {
    const alphabet = 'ab12.+-*/%^()[],?:!=<>&|"\' xyz_pmt';
    let seed = 42;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    for (let i = 0; i < 3000; i++) {
      const length = Math.floor(random() * 24);
      let source = '';
      for (let j = 0; j < length; j++) source += alphabet[Math.floor(random() * alphabet.length)];
      try {
        run(source, { a: 1, b: 2, x: 3, y: 'text', z: [1, 2] });
      } catch (error) {
        assert.ok(error instanceof ExprError, `${JSON.stringify(source)} threw ${String(error)}`);
      }
    }
  });
});
