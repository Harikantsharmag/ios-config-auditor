// The buttons and the real tool. This part also works without 3D; the 3D router only listens to it.
const $ = (id) => document.getElementById(id), wait = (ms) => new Promise((done) => setTimeout(done, ms));

/* ---- The two lines that change places ---- */
const tip = $('tip'), button = $('swap'), rows = document.querySelector('.rows'), keep = rows.querySelector('[data-line=keep]'), allow = rows.querySelector('[data-line=let]'), first = tip.textContent;
let turn = 0;
function show(right) {
  window.list.right = right; rows.append(...(right ? [keep, allow] : [allow, keep]));
  [...rows.children].forEach((li, i) => { li.querySelector('small').textContent = i ? (right ? 'Still used for the rest' : 'Never read') : 'The router stops here'; li.classList.toggle('dead', i === 1 && !right); });
  button.textContent = right ? 'Swap them back' : 'Swap the two lines';
}
window.list = {
  right: false, touched: false,
  async set(right) {
    show(right); document.dispatchEvent(new CustomEvent('order', { detail: right }));
    const now = ++turn; tip.textContent = 'The same request comes in again, and the router starts at the top.'; await wait(2300); if (now !== turn) return;
    tip.textContent = right ? 'Now line 1 says no, so the router stops there. The server is safe, and staff can still open everything else.' : first;
  },
  press() { this.touched = true; this.set(!this.right); },
  reset() { turn += 1; this.touched = false; show(false); tip.textContent = first; },
};
button.addEventListener('click', () => window.list.press());

/* Plain words for every rule. tests/test_site.py checks that none is missing. */
const PLAIN = {
  ACL001: ["This rule never works.", (m) => `Line ${m.match(/hidden by line (\d+)/)[1]} already ${/hidden by line \d+ '(\d+ )?permit/.test(m) ? "lets that traffic through" : "blocks that traffic"}.`],
  MGT001: ["Passwords can be read on the way in.", "Remote login is allowed without scrambling them first."],
  MGT006: ["A well-known default password is still in use.", "It is easy to guess, or it gives away too much control."],
  ACL004: ["This points to a list that doesn’t exist.", "With no list to check, everything is let through."],
  ACL003: ["This list lets everyone in.", "Nothing above it says no to anybody."],
  MGT003: ["The main password is poorly protected.", "It is missing, or stored so that it can be read."],
  MGT004: ["A password is stored where it can be read.", "Anyone who sees this file could use it."],
  MGT008: ["Remote login asks for no password.", "Anyone who connects is let straight in."],
  MGT002: ["Remote login is open to every computer.", "It should accept only the ones that need it."],
  MGT005: ["The control page is not encrypted.", "Someone on the network could watch the login."],
  MGT007: ["Logged-in sessions never close.", "A forgotten screen stays open for whoever finds it."],
  MGT009: ["No copy of the activity log is kept.", "If the device restarts, the record is lost."],
  MGT010: ["The clock is not set automatically.", "Times in the log can’t be trusted."],
  MGT011: ["An old kind of remote login is possible.", "The older version has known weaknesses."],
  L2001: ["A shared cable uses the default group.", "Traffic could slip from one group into another."],
  L2002: ["A shared cable carries every group.", "It should carry only the ones it needs."],
  L2003: ["This socket trusts whatever is plugged in.", "A stray network box could disrupt the office."],
  L2004: ["This socket can be talked into extra access.", "A computer could ask to join every group."],
  L2005: ["This desk is in the default group.", "Staff should have a group of their own."],
  L2006: ["A fake address service would be believed.", "It could send computers to the wrong place."],
  L3001: ["Routers here don’t check who they talk to.", "A fake one could redirect traffic."],
  L3002: ["Router messages are sent to staff desks.", "Only other routers need to see them."],
  ACL002: ["This line repeats an earlier one.", "It does nothing and makes the list harder to read."],
  ACL005: ["This list is never used.", "It was left behind, or someone forgot to switch it on."],
  ACL006: ["The tool could not read this line.", "A person should check it."],
};
const FIRST = ['ACL001', 'MGT001', 'MGT006'];

const BRIDGE = `
import json
from iosaudit.acl import Packet, access_lists, parse_port, to_int
from iosaudit.checks import audit
from iosaudit.parser import parse

def web_audit(text):
    return json.dumps([{"rule": f.rule, "line": f.line, "message": f.message, "fix": f.fix}
                       for f in audit(parse(text))])

def web_trace(text, source, destination, port):
    try:
        packet = Packet("tcp", to_int(source.strip()), to_int(destination.strip()),
                        destination_port=parse_port(port.strip()))
    except ValueError as error:
        return json.dumps({"error": str(error)})
    rule = access_lists(parse(text))["STAFF-IN"].first_match(packet)
    if rule is None:
        return json.dumps({"action": "deny", "text": "the implicit deny at the end of the list"})
    return json.dumps({"action": rule.action, "text": f"line {rule.line}: {rule.text}"})
`;
let loading;
const late = () => new Promise((_, fail) => setTimeout(() => fail(new Error('Python did not start in time')), 25000));
const python = () => (loading ??= Promise.race([start(), late()]).catch((error) => { loading = null; throw error; }));

async function file(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  return response.text();
}
async function start() {
  const { loadPyodide } = await import("https://cdn.jsdelivr.net/npm/pyodide@314.0.8/pyodide.mjs");
  const [runtime, ...code] = await Promise.all([
    loadPyodide(), ...["parser", "acl", "checks"].map((name) => file(`iosaudit/${name}.py`))]);
  runtime.FS.mkdir("iosaudit");
  runtime.FS.writeFile("iosaudit/__init__.py", "");
  ["parser", "acl", "checks"].forEach((name, i) => runtime.FS.writeFile(`iosaudit/${name}.py`, code[i]));
  runtime.runPython(BRIDGE);
  return runtime;
}
const router = (version) => file(`labs/${version}/edge-router.cfg`);

window.tool = {
  async audit(text) { const runtime = await python(); return JSON.parse(runtime.globals.get('web_audit')(text)); },
  async router(version) { return this.audit(await router(version)); },
};

/* ---- Check the settings in the box ---- */
const source = $('source'), status = $('status'), found = $('found'), all = $('all'), check = $('check');
let touched = false;
source.addEventListener('input', () => { touched = true; });
function item(f) {
  const [title, why] = PLAIN[f.rule], li = document.createElement('li'), line = document.createElement('b'), words = document.createElement('p'), strong = document.createElement('strong'), fix = document.createElement('p');
  line.textContent = `Line ${f.line}`; strong.textContent = title; words.append(strong, ' ', typeof why === 'function' ? why(f.message) : why);
  fix.className = 'fix'; fix.textContent = `How to fix it: ${f.fix}`; li.append(line, words, fix); return li;
}
check.addEventListener('click', async () => {
  if (!source.value.trim()) { status.textContent = 'Paste some settings first, then check them.'; source.focus(); return; }
  check.disabled = true; status.textContent = 'Starting the program. The first time takes a few seconds.';
  try {
    const list = await window.tool.audit(source.value), rank = (f) => FIRST.indexOf(f.rule) + 1 || 99;
    list.sort((a, b) => rank(a) - rank(b));
    $('count').textContent = list.length === 1 ? '1 problem' : `${list.length} problems`;
    const fill = (every) => { found.replaceChildren(...(every ? list : list.slice(0, 3)).map(item)); all.hidden = every || list.length <= 3; all.textContent = `Show all ${list.length}`; };
    fill(false); all.onclick = () => { fill(true); found.tabIndex = -1; found.focus({ preventScroll: true }); };
    status.textContent = list.length ? 'Just checked by the real program, in your browser.' : 'Just checked. None of the 25 rules found a problem.';
  } catch (error) { console.error(error); status.textContent = 'The program could not start. Check your connection and try again.'; }
  check.disabled = false;
});
$('clear').addEventListener('click', () => { touched = true; source.value = ''; source.focus(); });
/* Get the practice router and Python early, once the visitor is close, so the buttons feel quick. */
const near = new IntersectionObserver((entries, me) => { if (entries.some((e) => e.isIntersecting)) { me.disconnect(); python().catch(() => {}); } }, { rootMargin: '300px' });
near.observe(document.querySelector('.reads')); near.observe($('tool'));
router('before').then((text) => { if (!touched) source.value = text; }).catch(() => {});

/* ---- Follow one packet through the list ---- */
$('trace').addEventListener('submit', async (e) => {
  e.preventDefault(); const form = e.target, out = $('traced'); out.textContent = 'Starting the program.';
  try {
    const runtime = await python(), r = JSON.parse(runtime.globals.get('web_trace')(await router(form.router.value), form.source.value, form.destination.value, form.port.value));
    out.textContent = r.error ? `Check the details: ${r.error}.` : `${r.action === 'permit' ? 'Permitted' : 'Denied'} by ${r.text}`;
  } catch (error) { console.error(error); out.textContent = 'The program could not start. Check your connection and try again.'; }
});
