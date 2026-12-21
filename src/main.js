import './styles.css';

/** @typedef {'loading'|'empty'|'error'|'stale'|'data'} WidgetState */
/** @typedef {{ first: number|null, operator: string|null, waitingForOperand: boolean, display: number, hasError: boolean }} CalculatorState */

const app = document.querySelector('#app');
if (!app) throw new Error('Calculator root is missing');
const make = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
};

const header = make('header', 'widget-header');
const brand = make('div', 'brand');
const mark = make('span', 'brand-mark', '∑');
mark.setAttribute('aria-hidden', 'true');
const brandText = make('div', 'brand-copy');
brandText.append(make('span', 'eyebrow', 'QUICK / FINANCE'), make('span', 'brand-name', 'Calculator'));
brand.append(mark, brandText);
const contextButton = make('button', 'context-button', 'No instrument');
contextButton.type = 'button';
contextButton.disabled = true;
contextButton.setAttribute('aria-label', 'No linked instrument');
header.append(brand, contextButton);

const body = make('main', 'widget-body');
body.setAttribute('aria-label', 'Calculator');
const loadingPanel = make('section', 'state-panel loading-panel');
loadingPanel.setAttribute('aria-label', 'Loading calculator');
loadingPanel.append(make('span', 'skeleton-line'), make('span', 'skeleton-keys'));
const emptyPanel = make('section', 'state-panel state-message');
emptyPanel.append(make('span', 'state-icon', '＋'), make('p', '', 'Ready when you are. Start a calculation.'), make('button', 'state-action', 'Open calculator'));
const errorPanel = make('section', 'state-panel state-message');
errorPanel.setAttribute('role', 'alert');
errorPanel.append(make('span', 'state-icon', '!'), make('p', '', 'That operation can’t be calculated.'), make('button', 'state-action', 'Try again'));
const stalePanel = make('section', 'state-panel state-message');
stalePanel.append(make('span', 'state-icon', '↻'), make('p', '', 'Your result may be out of date.'), make('button', 'state-action', 'Refresh calculation'));
const dataPanel = make('section', 'state-panel calculator-panel');
dataPanel.setAttribute('aria-label', 'Calculator keypad and result');
const readout = make('div', 'readout');
readout.setAttribute('aria-live', 'polite');
readout.setAttribute('aria-atomic', 'true');
const expression = make('div', 'expression', 'Ready to calculate');
const result = make('output', 'result', '0');
result.setAttribute('aria-label', 'Result');
readout.append(expression, result);
const keypad = make('div', 'keypad');
keypad.setAttribute('role', 'group');
keypad.setAttribute('aria-label', 'Calculator keys');
const keys = [
    ['AC', 'clear', '', 'utility'], ['±', 'sign', '', 'utility'], ['%', 'percent', '', 'utility'], ['÷', 'operator', '/', 'operator'],
    ['7', 'digit', '7', ''], ['8', 'digit', '8', ''], ['9', 'digit', '9', ''], ['×', 'operator', '*', 'operator'],
    ['4', 'digit', '4', ''], ['5', 'digit', '5', ''], ['6', 'digit', '6', ''], ['−', 'operator', '-', 'operator'],
    ['1', 'digit', '1', ''], ['2', 'digit', '2', ''], ['3', 'digit', '3', ''], ['+', 'operator', '+', 'operator'],
    ['0', 'digit', '0', 'zero'], ['.', 'decimal', '', ''], ['=', 'equals', '', 'equals'],
];
for (const [label, action, value, kind] of keys) {
    const button = make('button', `key${kind ? ` ${kind}` : ''}`, label);
    button.type = 'button';
    button.dataset.action = action;
    if (value) button.dataset.value = value;
    const spoken = { AC: 'Clear', '±': 'Change sign', '÷': 'Divide', '×': 'Multiply', '−': 'Subtract', '+': 'Add', '=': 'Equals', '.': 'Decimal point' };
    button.setAttribute('aria-label', spoken[label] ?? label);
    keypad.append(button);
}
dataPanel.append(readout, keypad);
body.append(loadingPanel, emptyPanel, errorPanel, stalePanel, dataPanel);
app.replaceChildren(header, body);

const panels = { loading: loadingPanel, empty: emptyPanel, error: errorPanel, stale: stalePanel, data: dataPanel };
/** @param {WidgetState} state */
function showState(state) {
    for (const [name, panel] of Object.entries(panels)) panel.classList.toggle('is-visible', name === state);
}
/** @type {CalculatorState} */
const calc = { first: null, operator: null, waitingForOperand: true, display: 0, hasError: false };
let currentTicker = '';
let justCalculated = false;
let inputText = '0';

/** UI-only numeric formatter. */
function formatResult(value) {
    if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
    const stable = Math.abs(value) < 1e-10 ? 0 : Number(value.toPrecision(11));
    return stable.toLocaleString(undefined, { maximumFractionDigits: 8 });
}
function render() {
    result.textContent = !calc.waitingForOperand && !justCalculated ? inputText : formatResult(calc.display);
    const glyph = { '+': '+', '-': '−', '*': '×', '/': '÷' };
    expression.textContent = calc.operator && calc.first !== null
        ? `${formatResult(calc.first)} ${glyph[calc.operator] ?? ''}${calc.waitingForOperand ? '' : ` ${inputText}`}`
        : justCalculated ? 'Result' : 'Ready to calculate';
    const active = [...keypad.querySelectorAll('.operator')].find((button) => button.dataset.value === calc.operator);
    keypad.querySelectorAll('.operator').forEach((button) => button.classList.toggle('is-selected', button === active && calc.waitingForOperand));
    contextButton.textContent = currentTicker ? `● ${currentTicker}` : 'No instrument';
    contextButton.disabled = !currentTicker;
    contextButton.setAttribute('aria-label', currentTicker ? `Share ${currentTicker} instrument context` : 'No linked instrument');
}
function reset() {
    Object.assign(calc, { first: null, operator: null, waitingForOperand: true, display: 0, hasError: false });
    inputText = '0';
    justCalculated = false;
    showState('data');
    render();
}
function failCalculation() {
    calc.hasError = true;
    showState('error');
}
function calculate(a, b, operator) {
    if (operator === '+') return a + b;
    if (operator === '-') return a - b;
    if (operator === '*') return a * b;
    if (operator === '/') return b === 0 ? Number.NaN : a / b;
    return b;
}
function inputDigit(digit) {
    if (calc.hasError) reset();
    if (calc.waitingForOperand || justCalculated) {
        inputText = digit;
        calc.waitingForOperand = false;
        justCalculated = false;
    } else if (inputText === '0') inputText = digit;
    else if (inputText.length < 16) inputText += digit;
    calc.display = Number(inputText);
    render();
}
function chooseOperator(operator) {
    if (calc.hasError) return;
    if (calc.operator && !calc.waitingForOperand && calc.first !== null) {
        const next = calculate(calc.first, calc.display, calc.operator);
        if (!Number.isFinite(next)) return failCalculation();
        calc.display = next;
    }
    calc.first = calc.display;
    calc.operator = operator;
    calc.waitingForOperand = true;
    inputText = String(calc.display);
    justCalculated = false;
    render();
}
function equals() {
    if (calc.operator === null || calc.first === null || calc.hasError) return;
    const next = calculate(calc.first, calc.display, calc.operator);
    if (!Number.isFinite(next)) return failCalculation();
    calc.display = next;
    calc.first = null;
    calc.operator = null;
    calc.waitingForOperand = true;
    inputText = String(next);
    justCalculated = true;
    render();
}
function handleAction(action, value) {
    if (action === 'clear') return reset();
    if (action === 'digit') return inputDigit(value || '0');
    if (action === 'decimal') {
        if (calc.hasError) reset();
        if (calc.waitingForOperand || justCalculated) {
            inputText = '0.';
            calc.display = 0;
            calc.waitingForOperand = false;
            justCalculated = false;
        } else if (!inputText.includes('.')) inputText += '.';
        render();
        return;
    }
    if (action === 'operator' && value) return chooseOperator(value);
    if (action === 'equals') return equals();
    if (action === 'sign') {
        calc.display *= -1;
        inputText = String(calc.display);
        render();
        return;
    }
    if (action === 'percent') {
        calc.display /= 100;
        inputText = String(calc.display);
        render();
    }
}
keypad.addEventListener('click', (event) => {
    const button = event.target instanceof Element ? event.target.closest('button[data-action]') : null;
    if (button) handleAction(button.dataset.action ?? '', button.dataset.value);
});
document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    if (/^[0-9]$/.test(event.key)) return inputDigit(event.key);
    if (event.key === '.') return handleAction('decimal');
    if (['+', '-', '*', '/'].includes(event.key)) return chooseOperator(event.key);
    if (event.key === 'Enter' || event.key === '=') { event.preventDefault(); return equals(); }
    if (event.key === 'Backspace' || event.key === 'Escape') return reset();
    if (event.key === '%') return handleAction('percent');
});
emptyPanel.querySelector('button').addEventListener('click', () => showState('data'));
errorPanel.querySelector('button').addEventListener('click', reset);
stalePanel.querySelector('button').addEventListener('click', reset);
contextButton.addEventListener('click', () => {
    if (!currentTicker || typeof window.fdc3 === 'undefined') return;
    try { window.fdc3.broadcast({ type: 'fdc3.instrument', id: { ticker: currentTicker } }); }
    catch { /* Interop is optional; calculator remains usable. */ }
});
function acceptInstrument(context) {
    try {
        const ticker = context?.id?.ticker;
        if (typeof ticker !== 'string' || !/^[A-Za-z0-9.^=_-]{1,24}$/.test(ticker)) return;
        const normalized = ticker.toUpperCase();
        if (normalized === currentTicker) return;
        currentTicker = normalized;
        render();
    } catch { /* Ignore malformed context. */ }
}
function initFdc3() {
    if (typeof window.fdc3 === 'undefined') return;
    try {
        window.fdc3.addContextListener('fdc3.instrument', (context) => {
            try { acceptInstrument(context); }
            catch { /* Callback failures never break calculations. */ }
        });
    } catch { /* FDC3 is optional in preview and standalone contexts. */ }
}
function applyThemeColors() {
    const computed = getComputedStyle(document.documentElement);
    for (const token of ['--color-primary', '--color-primary-foreground', '--color-text', '--color-card', '--color-border', '--color-muted', '--color-text-muted']) {
        const value = computed.getPropertyValue(token).trim();
        if (value) app.style.setProperty(token, value);
    }
}
showState('data');
initFdc3();
render();
applyThemeColors();
window.matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyThemeColors);
new MutationObserver(applyThemeColors).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
