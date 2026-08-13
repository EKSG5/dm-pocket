(function exposeCalculator(globalScope) {
  const PATIENT_DEFAULTS = Object.freeze({
    days: 56,
    insulinCapacity: 300,
    insulinPrime: 2,
    weeklyCapacity: 300,
    smbgFrequency: 2
  });

  function calculateInsulin({ doses, capacity, prime }, days) {
    const validDoses = doses.filter((dose) => Number.isFinite(dose) && dose > 0);
    const injectionsPerDay = validDoses.filter((dose) => dose >= 1).length;
    if (validDoses.length === 0) return { pens: 0, exactPens: 0, injectionsPerDay: 0 };

    const dosePerDay = validDoses.reduce((total, dose) => total + dose, 0);
    const unitsPerDay = dosePerDay + prime * injectionsPerDay;
    const exactPens = (unitsPerDay * days) / capacity;
    return {
      pens: Math.ceil(exactPens),
      exactPens,
      injectionsPerDay
    };
  }

  function calculateNeedlePackages(requiredNeedles) {
    const bags = Math.ceil(requiredNeedles / 14);
    return {
      boxes: Math.ceil(bags / 5),
      bags
    };
  }

  function standardPrimeForCapacity(capacity) {
    return { 300: 2, 450: 3 }[capacity];
  }

  function calculateWeeklyInsulin({ dose, capacity }, days) {
    if (!Number.isFinite(dose) || dose <= 0) return { pens: 0, exactPens: 0, injections: 0 };

    const injections = days / 7;
    const totalUnits = (dose + 10) * injections;
    const exactPens = totalUnits / capacity;
    return {
      pens: Math.ceil(exactPens),
      exactPens,
      injections
    };
  }

  function addReserve(requiredPens, reservePens) {
    return requiredPens > 0 ? requiredPens + reservePens : 0;
  }

  function calculateSmbg(frequencyPerDay, days, stripsPerBox, lancetsPerBox) {
    const requiredTests = frequencyPerDay * days;
    return {
      requiredTests,
      stripBoxes: Math.ceil(requiredTests / stripsPerBox),
      lancetBoxes: Math.ceil(requiredTests / lancetsPerBox)
    };
  }

  function calculateLibreSensors(days, replacementDays = 14) {
    return Math.ceil(days / replacementDays);
  }

  function calculateDexcomSensors(days, replacementDays = 10) {
    return Math.ceil(days / replacementDays);
  }

  function calculateTargetWeight(heightCm, targetBmi) {
    if (!Number.isFinite(heightCm) || heightCm <= 0 || !Number.isFinite(targetBmi) || targetBmi <= 0) return null;
    const heightM = heightCm / 100;
    return heightM * heightM * targetBmi;
  }

  function calculateBmi(heightCm, weightKg) {
    if (!Number.isFinite(heightCm) || heightCm <= 0 || !Number.isFinite(weightKg) || weightKg <= 0) return null;
    const heightM = heightCm / 100;
    return weightKg / (heightM * heightM);
  }

  function calculateEnergy({ heightCm, targetBmi, factor, additionalEnergy = 0 }) {
    const targetWeight = calculateTargetWeight(heightCm, targetBmi);
    if (targetWeight === null || !Number.isFinite(factor) || factor <= 0) return null;
    const baseEnergy = targetWeight * factor;
    return {
      targetWeight,
      baseEnergy,
      additionalEnergy,
      totalEnergy: baseEnergy + additionalEnergy,
      roundedEnergy: Math.round(baseEnergy + additionalEnergy)
    };
  }

  const calculator = { PATIENT_DEFAULTS, calculateInsulin, calculateWeeklyInsulin, calculateNeedlePackages, standardPrimeForCapacity, addReserve, calculateSmbg, calculateLibreSensors, calculateDexcomSensors, calculateTargetWeight, calculateBmi, calculateEnergy };
  globalScope.InsulinCalculator = calculator;
  if (typeof module !== "undefined" && module.exports) module.exports = calculator;
})(typeof window !== "undefined" ? window : globalThis);
