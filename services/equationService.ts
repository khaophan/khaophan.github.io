
import type { EquationCoefficients, Solution, SolvedSystem, SolutionStep } from '../types';

function parseCoefficient(term: string, variable: 'x' | 'y'): number {
  if (!term) return 0;
  const cleanedTerm = term.replace(/\s/g, '');
  if (cleanedTerm === `+${variable}` || cleanedTerm === variable) return 1;
  if (cleanedTerm === `-${variable}`) return -1;
  return parseFloat(cleanedTerm.replace(variable, '')) || 0;
}

export function parseEquation(equationStr: string): EquationCoefficients | null {
  try {
    const original = equationStr;
    let preparedStr = equationStr.replace(/\s/g, '').replace(/--/g, '+').replace(/\+-/g, '-');
    if (!preparedStr.includes('=')) return null;

    const sides = preparedStr.split('=');
    let leftSide = sides[0];
    let rightSide = sides[1];

    let c = parseFloat(rightSide) || 0;
    
    // Move any constant from left to right
    const leftConstants = leftSide.match(/[+-]?\d+(\.\d+)?(?!x|y)/g);
    if (leftConstants) {
        leftConstants.forEach(val => {
            c -= parseFloat(val);
            leftSide = leftSide.replace(val, '');
        });
    }

    // Ensure left side starts with a sign for easier regex
    if (leftSide[0] !== '+' && leftSide[0] !== '-') {
      leftSide = '+' + leftSide;
    }

    const xTerm = leftSide.match(/[+-][\d\.]*x/)?.[0] || '';
    const yTerm = leftSide.match(/[+-][\d\.]*y/)?.[0] || '';

    const a = parseCoefficient(xTerm, 'x');
    const b = parseCoefficient(yTerm, 'y');

    if (isNaN(a) || isNaN(b) || isNaN(c)) return null;
    
    return { a, b, c, original };
  } catch (error) {
    return null;
  }
}

const formatNumber = (n: number) => {
    const rounded = Math.round(n * 1e6) / 1e6;
    return Number.isInteger(rounded) ? rounded.toString() : rounded.toFixed(2).replace(/\.00$/, '');
};

const formatTerm = (coeff: number, variable: string, leadingPlus = false): string => {
    if (coeff === 0) return '';
    const sign = coeff < 0 ? '-' : (leadingPlus ? '+' : '');
    const absCoeff = Math.abs(coeff);
    const numStr = absCoeff === 1 ? '' : formatNumber(absCoeff);
    return `${sign} ${numStr}${variable}`.trim();
};

const getEquationParts = (coeffs: { a: number, b: number, c: number }): {left: string, right: string} => {
    const { a, b, c } = coeffs;
    let parts: string[] = [];
    if (a !== 0) parts.push(formatTerm(a, 'x'));
    if (b !== 0) parts.push(formatTerm(b, 'y', a !== 0));
    
    let leftSide = parts.join(' ').trim();
    if (leftSide.startsWith('+ ')) {
        leftSide = leftSide.substring(2);
    }
    if (leftSide === '') leftSide = '0';

    return {
        left: leftSide.replace(/\+ -/g, '-'),
        right: formatNumber(c)
    };
};

// --- Step Generation Helpers ---

const solveForXAndSubstitute = (coeffA: number, coeffC: number, x_val: number, subEq: EquationCoefficients, subEqLabel: string, steps: SolutionStep[]) => {
    if (coeffA !== 1) {
        if (coeffA === -1) {
             steps.push({ type: 'equation', left: 'x', right: formatNumber(-coeffC) });
        } else {
             steps.push({ type: 'equation', left: 'x', right: `${formatNumber(coeffC)} / ${formatNumber(coeffA)}` });
        }
    }
    steps.push({ type: 'equation', left: 'x', right: formatNumber(x_val) });

    const { a, b, c } = subEq;
    steps.push({ type: 'header', content: `แทนค่า x = ${formatNumber(x_val)} เพื่อหาค่า y` });
    steps.push({ type: 'text', content: `เลือกใช้สมการ ${subEqLabel}: ${subEq.original}` });
    const subParts = getEquationParts({ a, b, c });
    const replacedTerm = formatTerm(a, `(${formatNumber(x_val)})`);
    const remainingTerm = formatTerm(b, 'y', a !== 0);
    steps.push({ type: 'equation', left: `${replacedTerm} ${remainingTerm}`, right: subParts.right });

    const intermediate = a * x_val;
    steps.push({ type: 'equation', left: `${formatNumber(intermediate)} ${formatTerm(b, 'y', true)}`, right: formatNumber(c) });
    steps.push({ type: 'equation', left: `${getEquationParts({a: 0, b, c: 0}).left}`, right: `${formatNumber(c)} - ${formatNumber(intermediate)}` });
    const y_val_right = c - intermediate;
    steps.push({ type: 'equation', left: `${getEquationParts({a: 0, b, c: 0}).left}`, right: formatNumber(y_val_right) });
    if (b !== 1) {
        steps.push({ type: 'equation', left: 'y', right: `${formatNumber(y_val_right)} / ${formatNumber(b)}` });
    }
    steps.push({ type: 'equation', left: 'y', right: formatNumber(y_val_right / b) });
};

const solveForYAndSubstitute = (coeffB: number, coeffC: number, y_val: number, subEq: EquationCoefficients, subEqLabel: string, steps: SolutionStep[]) => {
    if (coeffB !== 1) {
         if (coeffB === -1) {
            steps.push({ type: 'equation', left: 'y', right: formatNumber(-coeffC) });
        } else {
            steps.push({ type: 'equation', left: 'y', right: `${formatNumber(coeffC)} / ${formatNumber(coeffB)}` });
        }
    }
    steps.push({ type: 'equation', left: 'y', right: formatNumber(y_val) });

    const { a, b, c } = subEq;
    steps.push({ type: 'header', content: `แทนค่า y = ${formatNumber(y_val)} เพื่อหาค่า x` });
    steps.push({ type: 'text', content: `เลือกใช้สมการ ${subEqLabel}: ${subEq.original}` });
    const subParts = getEquationParts({ a, b, c });
    const xTerm = formatTerm(a, 'x');
    const replacedTerm = formatTerm(b, `(${formatNumber(y_val)})`, a !== 0);
    steps.push({ type: 'equation', left: `${xTerm} ${replacedTerm}`, right: subParts.right });

    const intermediate = b * y_val;
    steps.push({ type: 'equation', left: `${formatTerm(a, 'x')} + ${formatNumber(intermediate)}`, right: formatNumber(c) });
    steps.push({ type: 'equation', left: `${formatTerm(a, 'x')}`, right: `${formatNumber(c)} - ${formatNumber(intermediate)}` });
    const x_val_right = c - intermediate;
    steps.push({ type: 'equation', left: `${formatTerm(a, 'x')}`, right: formatNumber(x_val_right) });
    if (a !== 1) {
        steps.push({ type: 'equation', left: 'x', right: `${formatNumber(x_val_right)} / ${formatNumber(a)}` });
    }
    steps.push({ type: 'equation', left: 'x', right: formatNumber(x_val_right / a) });
};


const generateSubstitutionSteps = (eqToSub: EquationCoefficients, eqToReceive: EquationCoefficients, subEqLabel: '(1)' | '(2)', receiveEqLabel: '(1)' | '(2)', steps: SolutionStep[]) => {
    // This logic has become complex and less common with the improved elimination strategies.
    // For simplicity and clarity, we'll keep the existing substitution logic which is triggered for simpler cases (a=0 or b=0)
    const { a: a1, b: b1, c: c1, original: o1 } = eqToSub;
    const { a: a2, b: b2, c: c2, original: o2 } = eqToReceive;
    
    if (b1 === 0) { // Solve for x in eqToSub
        steps.push({ type: 'text', content: `จากสมการ ${subEqLabel}, เราสามารถจัดรูปเพื่อหาค่า x ได้โดยตรง:`});
        const x = c1 / a1;
        steps.push({ type: 'equation', left: getEquationParts({a: a1, b: b1, c: c1}).left, right: getEquationParts({a: a1, b: b1, c: c1}).right});
        solveForXAndSubstitute(a1, c1, x, eqToReceive, receiveEqLabel, steps);

    } else { // a1 === 0, solve for y in eqToSub
        steps.push({ type: 'text', content: `จากสมการ ${subEqLabel}, เราสามารถจัดรูปเพื่อหาค่า y ได้โดยตรง:`});
        const y = c1 / b1;
        steps.push({ type: 'equation', left: getEquationParts({a: a1, b: b1, c: c1}).left, right: getEquationParts({a: a1, b: b1, c: c1}).right});
        solveForYAndSubstitute(b1, c1, y, eqToReceive, receiveEqLabel, steps);
    }
};

const generateEliminationSteps = (eq1: EquationCoefficients, eq2: EquationCoefficients, solution: Solution, steps: SolutionStep[]) => {
    const { a: a1, b: b1, c: c1 } = eq1;
    const { a: a2, b: b2, c: c2 } = eq2;
    const { x, y } = solution;
    
    const eq1Parts = getEquationParts(eq1);
    const eq2Parts = getEquationParts(eq2);

    // Strategy 1: Direct elimination by adding/subtracting
    if (b1 + b2 === 0) {
        steps.push({ type: 'text', content: 'สังเกตว่าสัมประสิทธิ์ของ y เป็นจำนวนตรงข้ามกัน เราจึงนำสมการ (1) บวกกับสมการ (2) เพื่อกำจัด y:' });
        const new_a = a1 + a2, new_c = c1 + c2;
        steps.push({
            type: 'equation-stack',
            eq1Left: eq1Parts.left, eq1Right: eq1Parts.right, eq1Label: '(1)',
            eq2Left: eq2Parts.left, eq2Right: eq2Parts.right, eq2Label: '(2)',
            operator: '+',
            resultLeft: getEquationParts({ a: new_a, b: 0, c: new_c }).left,
            resultRight: getEquationParts({ a: new_a, b: 0, c: new_c }).right,
        });
        solveForXAndSubstitute(new_a, new_c, x!, eq1, '(1)', steps);
        return;
    }
    if (b1 === b2) {
        steps.push({ type: 'text', content: 'สังเกตว่าสัมประสิทธิ์ของ y เท่ากัน เราจึงนำสมการ (1) ลบด้วยสมการ (2) เพื่อกำจัด y:' });
        const new_a = a1 - a2, new_c = c1 - c2;
         steps.push({
            type: 'equation-stack',
            eq1Left: eq1Parts.left, eq1Right: eq1Parts.right, eq1Label: '(1)',
            eq2Left: eq2Parts.left, eq2Right: eq2Parts.right, eq2Label: '(2)',
            operator: '-',
            resultLeft: getEquationParts({ a: new_a, b: 0, c: new_c }).left,
            resultRight: getEquationParts({ a: new_a, b: 0, c: new_c }).right,
        });
        solveForXAndSubstitute(new_a, new_c, x!, eq1, '(1)', steps);
        return;
    }
    if (a1 + a2 === 0) {
        steps.push({ type: 'text', content: 'สังเกตว่าสัมประสิทธิ์ของ x เป็นจำนวนตรงข้ามกัน เราจึงนำสมการ (1) บวกกับสมการ (2) เพื่อกำจัด x:' });
        const new_b = b1 + b2, new_c = c1 + c2;
        steps.push({
            type: 'equation-stack',
            eq1Left: eq1Parts.left, eq1Right: eq1Parts.right, eq1Label: '(1)',
            eq2Left: eq2Parts.left, eq2Right: eq2Parts.right, eq2Label: '(2)',
            operator: '+',
            resultLeft: getEquationParts({ a: 0, b: new_b, c: new_c }).left,
            resultRight: getEquationParts({ a: 0, b: new_b, c: new_c }).right,
        });
        solveForYAndSubstitute(new_b, new_c, y!, eq1, '(1)', steps);
        return;
    }
    if (a1 === a2) {
        steps.push({ type: 'text', content: 'สังเกตว่าสัมประสิทธิ์ของ x เท่ากัน เราจึงนำสมการ (1) ลบด้วยสมการ (2) เพื่อกำจัด x:' });
        const new_b = b1 - b2, new_c = c1 - c2;
        steps.push({
            type: 'equation-stack',
            eq1Left: eq1Parts.left, eq1Right: eq1Parts.right, eq1Label: '(1)',
            eq2Left: eq2Parts.left, eq2Right: eq2Parts.right, eq2Label: '(2)',
            operator: '-',
            resultLeft: getEquationParts({ a: 0, b: new_b, c: new_c }).left,
            resultRight: getEquationParts({ a: 0, b: new_b, c: new_c }).right,
        });
        solveForYAndSubstitute(new_b, new_c, y!, eq1, '(1)', steps);
        return;
    }

    // Strategy 2: Elimination by single multiplication
    if (b2 !== 0 && Number.isInteger(b1 / b2)) {
        const multiplier = -b1 / b2;
        steps.push({ type: 'text', content: `เพื่อกำจัด y, เราจะคูณสมการ (2) ด้วย ${formatNumber(multiplier)}:` });
        const eq2_new_coeffs = { a: a2 * multiplier, b: b2 * multiplier, c: c2 * multiplier };
        const eq2_new_parts = getEquationParts(eq2_new_coeffs);
        steps.push({ type: 'equation', left: eq2_new_parts.left, right: eq2_new_parts.right, label: '(3)' });
        steps.push({ type: 'text', content: 'จากนั้น นำสมการ (1) มาบวกกับสมการใหม่ (3):' });
        const new_a = a1 + eq2_new_coeffs.a, new_c = c1 + eq2_new_coeffs.c;
        steps.push({
            type: 'equation-stack',
            eq1Left: eq1Parts.left, eq1Right: eq1Parts.right, eq1Label: '(1)',
            eq2Left: eq2_new_parts.left, eq2Right: eq2_new_parts.right, eq2Label: '(3)',
            operator: '+',
            resultLeft: getEquationParts({a: new_a, b:0, c: new_c}).left,
            resultRight: getEquationParts({a: new_a, b:0, c: new_c}).right
        });
        solveForXAndSubstitute(new_a, new_c, x!, eq1, '(1)', steps);
        return;
    }
     if (a2 !== 0 && Number.isInteger(a1 / a2)) {
        const multiplier = -a1 / a2;
        steps.push({ type: 'text', content: `เพื่อกำจัด x, เราจะคูณสมการ (2) ด้วย ${formatNumber(multiplier)}:` });
        const eq2_new_coeffs = { a: a2 * multiplier, b: b2 * multiplier, c: c2 * multiplier };
        const eq2_new_parts = getEquationParts(eq2_new_coeffs);
        steps.push({ type: 'equation', left: eq2_new_parts.left, right: eq2_new_parts.right, label: '(3)' });
        steps.push({ type: 'text', content: 'จากนั้น นำสมการ (1) มาบวกกับสมการใหม่ (3):' });
        const new_b = b1 + eq2_new_coeffs.b, new_c = c1 + eq2_new_coeffs.c;
        steps.push({
            type: 'equation-stack',
            eq1Left: eq1Parts.left, eq1Right: eq1Parts.right, eq1Label: '(1)',
            eq2Left: eq2_new_parts.left, eq2Right: eq2_new_parts.right, eq2Label: '(3)',
            operator: '+',
            resultLeft: getEquationParts({a: 0, b:new_b, c: new_c}).left,
            resultRight: getEquationParts({a: 0, b:new_b, c: new_c}).right
        });
        solveForYAndSubstitute(new_b, new_c, y!, eq1, '(1)', steps);
        return;
    }
    
    // Strategy 3: Default double multiplication (eliminate y)
    steps.push({ type: 'text', content: 'ในกรณีนี้ เราจะใช้วิธีคูณสมการทั้งสองเพื่อกำจัดตัวแปร y:' });
    const m1 = b2, m2 = -b1;
    
    const eq1_new_coeffs = { a: a1 * m1, b: b1 * m1, c: c1 * m1 };
    const eq1_new_parts = getEquationParts(eq1_new_coeffs);
    const eq2_new_coeffs = { a: a2 * m2, b: b2 * m2, c: c2 * m2 };
    const eq2_new_parts = getEquationParts(eq2_new_coeffs);
    
    steps.push({ type: 'text', content: `คูณสมการ (1) ทั้งสองข้างด้วย ${formatNumber(m1)}:` });
    steps.push({ type: 'equation', left: eq1_new_parts.left, right: eq1_new_parts.right, label: '(3)' });
    
    steps.push({ type: 'text', content: `คูณสมการ (2) ทั้งสองข้างด้วย ${formatNumber(m2)}:` });
    steps.push({ type: 'equation', left: eq2_new_parts.left, right: eq2_new_parts.right, label: '(4)' });
    
    steps.push({ type: 'text', content: `นำสมการ (3) มาบวกกับสมการ (4):` });
    const new_a = eq1_new_coeffs.a + eq2_new_coeffs.a, new_c = eq1_new_coeffs.c + eq2_new_coeffs.c;
    steps.push({
        type: 'equation-stack',
        eq1Left: eq1_new_parts.left, eq1Right: eq1_new_parts.right, eq1Label: '(3)',
        eq2Left: eq2_new_parts.left, eq2Right: eq2_new_parts.right, eq2Label: '(4)',
        operator: '+',
        resultLeft: getEquationParts({ a: new_a, b: 0, c: new_c }).left,
        resultRight: getEquationParts({ a: new_a, b: 0, c: new_c }).right,
    });
    solveForXAndSubstitute(new_a, new_c, x!, eq1, '(1)', steps);
};

export function solveSystem(eq1: EquationCoefficients, eq2: EquationCoefficients): Omit<SolvedSystem, 'eq1Coeffs' | 'eq2Coeffs'> {
  const { a: a1, b: b1, c: c1 } = eq1;
  const { a: a2, b: b2, c: c2 } = eq2;

  const D = a1 * b2 - a2 * b1;
  const Dx = c1 * b2 - c2 * b1;
  const Dy = a1 * c2 - a2 * c1;

  const solution: Solution = { type: 'none' };
  const steps: SolutionStep[] = [];

  steps.push({ type: 'header', content: 'โจทย์:' });
  steps.push({ type: 'equation', left: getEquationParts(eq1).left, right: getEquationParts(eq1).right, label: '(1)'});
  steps.push({ type: 'equation', left: getEquationParts(eq2).left, right: getEquationParts(eq2).right, label: '(2)'});

  if (D !== 0) {
    solution.type = 'unique';
    solution.x = Dx / D;
    solution.y = Dy / D;

    steps.push({ type: 'header', content: 'ขั้นตอนการแก้ปัญหา:' });

    if (a1 === 0 || b1 === 0) {
        steps.push({ type: 'text', content: 'เลือกใช้วิธีแทนค่า (Substitution Method) เนื่องจากสมการ (1) สามารถจัดรูปได้ง่าย' });
        generateSubstitutionSteps(eq1, eq2, '(1)', '(2)', steps);
    } else if (a2 === 0 || b2 === 0) {
        steps.push({ type: 'text', content: 'เลือกใช้วิธีแทนค่า (Substitution Method) เนื่องจากสมการ (2) สามารถจัดรูปได้ง่าย' });
        generateSubstitutionSteps(eq2, eq1, '(2)', '(1)', steps);
    } else {
        steps.push({ type: 'text', content: 'เลือกใช้วิธีการกำจัดตัวแปร (Elimination Method)' });
        generateEliminationSteps(eq1, eq2, solution, steps);
    }
    
    steps.push({ type: 'header', content: 'คำตอบสุดท้าย:' });
    steps.push({ type: 'text', content: `(x, y) = (${formatNumber(solution.x)}, ${formatNumber(solution.y)})` });

    steps.push({ type: 'header', content: 'บทสรุป:' });
    steps.push({ type: 'text', content: 'จากบทสรุปดังนั้น ระบบสมการนี้มีคำตอบเดียวที่ไม่ซ้ำกัน' });


  } else if (Dx === 0 && Dy === 0) {
    solution.type = 'infinite';
    steps.push({ type: 'header', content: 'ผลลัพธ์:' });
    steps.push({ type: 'text', content: 'จากบทสรุปดังนั้น สมการทั้งสองเป็นเส้นตรงเดียวกัน จึงมีคำตอบมากมายไม่สิ้นสุด' });

  } else {
    solution.type = 'none';
    steps.push({ type: 'header', content: 'ผลลัพธ์:' });
    steps.push({ type: 'text', content: 'จากบทสรุปดังนั้น สมการทั้งสองเป็นเส้นขนานกัน จึงไม่มีคำตอบสำหรับระบบสมการนี้' });
  }

  return { solution, steps };
}
