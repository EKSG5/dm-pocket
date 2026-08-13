const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const calculator = require("../calculator.js");

let passed = 0;
let failed = 0;

function test(name, callback) {
  try {
    callback();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (error) {
    failed += 1;
    console.error(`FAIL  ${name}`);
    console.error(`      ${error.message}`);
  }
}

function assertPens(result, expectedPens, expectedExact) {
  assert.equal(result.pens, expectedPens);
  assert.equal(result.exactPens.toFixed(1), expectedExact);
}

test("1. 通常インスリンと予備本数", () => {
  const result = calculator.calculateInsulin({ doses: [8, 8, 8, 0], capacity: 300, prime: 2 }, 56);
  assertPens(result, 6, "5.6");
  assert.equal(calculator.addReserve(result.pens, 0), 6);
  assert.equal(calculator.addReserve(result.pens, 2), 8);
});

test("2. インスリン②と注射針", () => {
  const first = calculator.calculateInsulin({ doses: [8, 8, 8, 0], capacity: 300, prime: 2 }, 56);
  const second = calculator.calculateInsulin({ doses: [0, 0, 0, 10], capacity: 300, prime: 2 }, 56);
  assertPens(first, 6, "5.6");
  assertPens(second, 3, "2.2");
  const needles = (first.injectionsPerDay + second.injectionsPerDay) * 56;
  assert.equal(needles, 224);
  assert.deepEqual(calculator.calculateNeedlePackages(needles), { boxes: 4, bags: 16 });
});

test("3. 450単位/本", () => {
  const prime = calculator.standardPrimeForCapacity(450);
  assert.equal(prime, 3);
  const result = calculator.calculateInsulin({ doses: [20, 0, 0, 0], capacity: 450, prime }, 28);
  assertPens(result, 2, "1.4");
});

test("3b. 通常インスリンの空打ちは容量から固定", () => {
  assert.equal(calculator.standardPrimeForCapacity(300), 2);
  assert.equal(calculator.standardPrimeForCapacity(450), 3);
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.doesNotMatch(html, /data-choice="prime"/);
  assert.equal((html.match(/data-prime-display/g) || []).length, 3);
});

test("4. 週1回インスリンと注射針", () => {
  const result = calculator.calculateWeeklyInsulin({ dose: 60, capacity: 300 }, 56);
  assertPens(result, 2, "1.9");
  assert.equal(result.injections, 8);
  assert.deepEqual(calculator.calculateNeedlePackages(result.injections), { boxes: 1, bags: 1 });
});

test("5. 投与量0では予備を加算しない", () => {
  const daily = calculator.calculateInsulin({ doses: [0, 0, 0, 0], capacity: 300, prime: 2 }, 56);
  const weekly = calculator.calculateWeeklyInsulin({ dose: 0, capacity: 300 }, 56);
  assertPens(daily, 0, "0.0");
  assertPens(weekly, 0, "0.0");
  assert.equal(calculator.addReserve(daily.pens, 2), 0);
  assert.equal(calculator.addReserve(weekly.pens, 2), 0);
});

test("6. SMBG 初期包装", () => {
  assert.deepEqual(calculator.calculateSmbg(2, 56, 30, 30), {
    requiredTests: 112,
    stripBoxes: 4,
    lancetBoxes: 4
  });
});

test("7. SMBG 包装設定変更", () => {
  assert.deepEqual(calculator.calculateSmbg(2, 56, 25, 50), {
    requiredTests: 112,
    stripBoxes: 5,
    lancetBoxes: 3
  });
});

test("8. リブレ（標準14日・変更15日）", () => {
  const cases = [[7, 1], [14, 1], [28, 2], [56, 4], [84, 6], [91, 7]];
  cases.forEach(([days, sensors]) => assert.equal(calculator.calculateLibreSensors(days, 14), sensors));
  assert.equal(calculator.calculateLibreSensors(56, 15), 4);
});

test("9. Dexcom（標準10日・変更12日）", () => {
  const cases = [[7, 1], [14, 2], [28, 3], [56, 6], [84, 9], [91, 10]];
  cases.forEach(([days, sensors]) => assert.equal(calculator.calculateDexcomSensors(days, 10), sensors));
  assert.equal(calculator.calculateDexcomSensors(56, 12), 5);
});

test("10. リセット値と設定の非初期化", () => {
  assert.deepEqual(calculator.PATIENT_DEFAULTS, {
    days: 56,
    insulinCapacity: 300,
    insulinPrime: 2,
    weeklyCapacity: 300,
    smbgFrequency: 2
  });

  const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const resetSource = appSource.match(/function resetPatientInputs\(\) \{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(resetSource, /PATIENT_DEFAULTS\.days/);
  assert.match(resetSource, /input\.value = ""/);
  assert.match(resetSource, /PATIENT_DEFAULTS\.smbgFrequency/);
  ["showInsulin3", "showWeekly", "showLibre", "showDexcom", "libreReplacementDays", "dexcomReplacementDays", "reservePens", "smbgStripsPerBox", "smbgLancetsPerBox", "saveSettings"].forEach((key) => {
    assert.doesNotMatch(resetSource, new RegExp(key));
  });
});

test("11. 指示エネルギー（BMI 22・係数30）", () => {
  const result = calculator.calculateEnergy({ heightCm: 160, targetBmi: 22, factor: 30 });
  assert.equal(result.targetWeight.toFixed(1), "56.3");
  assert.equal(result.roundedEnergy, 1690);
});

test("12. 現在BMI", () => {
  assert.equal(calculator.calculateBmi(160, 65).toFixed(1), "25.4");
  assert.equal(calculator.calculateBmi(160, null), null);
});

test("13. 指示エネルギー（係数25）", () => {
  const result = calculator.calculateEnergy({ heightCm: 160, targetBmi: 22, factor: 25 });
  assert.equal(result.roundedEnergy, 1408);
});

[
  ["妊娠初期", 50, 1740],
  ["妊娠中期", 250, 1940],
  ["妊娠後期", 450, 2140],
  ["授乳期", 350, 2040]
].forEach(([label, additionalEnergy, expected]) => {
  test(`14. ${label}の指示エネルギー`, () => {
    const result = calculator.calculateEnergy({ heightCm: 160, targetBmi: 22, factor: 30, additionalEnergy });
    assert.equal(result.roundedEnergy, expected);
  });
});

test("15. 状態UI・係数30・妊娠時固定・リセット", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const stateGroup = html.match(/data-energy-choice="state"[\s\S]*?<\/div>/)?.[0] || "";
  const factorGroup = html.match(/data-energy-choice="factor"[\s\S]*?<\/div>/)?.[0] || "";
  const stageGroup = html.match(/data-energy-choice="stage"[\s\S]*?<\/div>/)?.[0] || "";
  assert.match(stateGroup, /class="selected" data-value="normal" aria-pressed="true">通常/);
  assert.match(stateGroup, /data-value="pregnancy" aria-pressed="false">妊娠・授乳期/);
  assert.equal((stateGroup.match(/<button/g) || []).length, 2);
  assert.doesNotMatch(stateGroup, /65歳未満|65～74歳|75歳以上/);
  assert.match(factorGroup, /class="selected" data-value="30" aria-pressed="true"/);
  assert.equal((factorGroup.match(/<button/g) || []).length, 4);
  assert.equal((stageGroup.match(/<button/g) || []).length, 4);
  assert.equal((stageGroup.match(/disabled/g) || []).length, 4);
  assert.match(appSource, /if \(pregnant\) selectEnergyButton\("factor", "30"\)/);
  assert.match(appSource, /selectedEnergyValue\("state"\) === "pregnancy"/);
  assert.match(appSource, /group\.dataset\.energyChoice === "state"\) selectEnergyButton\("factor", "30"\)/);
  assert.match(appSource, /button\.disabled = pregnant && button\.dataset\.value !== "30"/);
  assert.match(appSource, /stageButtons\.forEach\(\(button\) => \{ button\.disabled = !pregnant; \}\)/);
  assert.match(appSource, /selectEnergyButton\("stage", "50"\)/);
  const resetSource = appSource.match(/function resetEnergyInputs\(\) \{[\s\S]*?\n\}/)?.[0] || "";
  assert.match(resetSource, /selectEnergyButton\("state", "normal"\)/);
  assert.match(resetSource, /selectEnergyButton\("factor", "30"\)/);
});

test("16. 指示エネルギーのヘルプと妊娠前肥満の注意表示", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  assert.equal((html.match(/class="help-button"/g) || []).length, 3);
  ["目標BMIの目安", "エネルギー係数の目安", "妊娠・授乳期の目安", "※妊娠前肥満の場合は付加エネルギー量なし"].forEach((text) => {
    assert.match(html, new RegExp(text));
  });
});

test("17. 指示エネルギー結果欄の高さを常時固定", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const styles = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  assert.match(html, /class="energy-result-auxiliary"/);
  assert.doesNotMatch(html, /id="energy-pregnancy-(?:detail|note)"[^>]* hidden/);
  assert.match(styles, /\.energy-result-card \{[^}]*height: calc\(108px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(styles, /\.energy-result-auxiliary \{ height: 30px; \}/);
});

test("18. 2つのドロップダウンメニューの排他表示と外側クリック", () => {
  const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  assert.match(appSource, /categoryButton\.addEventListener\("click"[\s\S]*?appMenu\.hidden = true/);
  assert.match(appSource, /menuButton\.addEventListener\("click"[\s\S]*?categoryMenu\.hidden = true/);
  assert.match(appSource, /document\.addEventListener\("click", \(event\) => \{/);
  assert.match(appSource, /!menu\.contains\(event\.target\) && !menuButton\.contains\(event\.target\)/);
  assert.match(appSource, /!categoryMenu\.contains\(event\.target\) && !categoryButton\.contains\(event\.target\)/);
});

test("19. 結果欄の実数表示統一とSMBG穿刺針本数の描画", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const styles = fs.readFileSync(path.join(__dirname, "..", "styles.css"), "utf8");
  const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  ["detail-insulin-1", "result-needle-count", "result-smbg-required", "result-smbg-lancet-count"].forEach((id) => {
    assert.match(html, new RegExp(`class="[^"]*actual-result[^"]*" id="${id}"`));
  });
  assert.match(styles, /\.actual-result \{[^}]*font-size: \.9rem !important/);
  assert.match(appSource, /#result-smbg-lancet-count"\)\.textContent = `\$\{smbgResult\.requiredTests\}本`/);
});

test("20. PWAの恒久的な自動更新方式", () => {
  const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
  const appSource = fs.readFileSync(path.join(__dirname, "..", "app.js"), "utf8");
  const workerSource = fs.readFileSync(path.join(__dirname, "..", "service-worker.js"), "utf8");
  assert.match(html, /href="\.\/styles\.css"/);
  assert.match(html, /src="\.\/calculator\.js"/);
  assert.match(html, /src="\.\/app\.js"/);
  assert.doesNotMatch(html, /[?&]v=\d+/);
  assert.match(appSource, /register\("\.\/service-worker\.js", \{\s*scope: "\.\/",\s*updateViaCache: "none"/);
  assert.match(appSource, /await registration\.update\(\)/);
  assert.match(appSource, /controllerchange/);
  assert.match(workerSource, /const CACHE_NAME = "diabetes-calculator-app-shell"/);
  assert.match(workerSource, /new Request\(event\.request, \{ cache: "no-store" \}\)/);
  assert.match(workerSource, /key\.startsWith\(CACHE_PREFIX\) && key !== CACHE_NAME/);
});

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
