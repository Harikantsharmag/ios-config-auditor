// The page works without this file. It adds the guessing game, the draggable
// board, the drawn brass line and the live tool.
const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((done) => setTimeout(done, calm ? 0 : ms));

/* Push-in letters: each one sits very slightly crooked. */
document.querySelectorAll(".set").forEach((node, k) => {
  const text = node.textContent;
  const board = document.createElement("span");
  board.ariaHidden = "true";
  let n = 0;
  text.split(" ").forEach((word, i) => {
    if (i) board.append(" ");
    const w = document.createElement("span");
    w.className = "w";
    for (const letter of word) {
      const l = document.createElement("span");
      const r = (Math.sin(++n * 12.9 + (k + 1) * 78.2) * 43758.5) % 1;
      l.className = "l";
      l.textContent = letter;
      l.style.transform = `translateY(${(r * 1.5).toFixed(2)}px) rotate(${(r * 1.1).toFixed(2)}deg)`;
      w.append(l);
    }
    board.append(w);
  });
  const spoken = document.createElement("span");
  spoken.className = "vh";
  spoken.textContent = text;
  node.replaceChildren(spoken, board);
});

/* The guess. */
const scene = document.querySelector(".scene");
const sam = scene.querySelector(".sm");
const lines = [...document.querySelectorAll("#b1 li")];
const [guesses, after] = document.querySelectorAll("#ask .choices");
const question = $("question").textContent;
let walk;

async function answer(guess) {
  guesses.querySelectorAll("button").forEach((b) => (b.disabled = true));
  $("question").textContent = "The guard starts at line 1.";
  lines[0].classList.add("now");
  await wait(1300);
  $("question").textContent = "Sam is staff, so line 1 fits. The guard stops reading.";
  await wait(1500);
  scene.classList.add("in");
  const rise = getComputedStyle(scene).position === "relative" ? -20 : -32;
  walk = sam.animate(
    [0, 0.25, 0.5, 0.75, 1].map((t, i) => ({
      transform: `translate(${104 * t}%, ${rise * t - (i % 2 ? 1.2 : 0)}%) scale(${1 - 0.2 * t})`,
    })),
    { duration: calm ? 0 : 1700, easing: "ease-in-out", fill: "forwards" });
  await walk.finished;
  $("question").textContent = { in: "You got it. Sam gets in.", out: "Not this time. Sam gets in.", show: "Sam gets in." }[guess]
    + " The guard never reached line 2, which was meant to stop this.";
  guesses.hidden = true;
  after.hidden = false;
  $("why").focus({ preventScroll: true });
}
guesses.onclick = (e) => e.target.dataset.guess && answer(e.target.dataset.guess);
$("why").onclick = () => $("board").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
$("again").onclick = () => {
  walk?.cancel();
  scene.classList.remove("in");
  lines[0].classList.remove("now");
  $("question").textContent = question;
  after.hidden = true;
  guesses.hidden = false;
  guesses.querySelectorAll("button").forEach((b) => (b.disabled = false));
  guesses.querySelector("button").focus({ preventScroll: true });
};

/* The board where the order can change. */
const swap = $("swap");
const list = swap.querySelector("ol");
const keep = list.querySelector("[data-row=keep]");
const allow = list.querySelector("[data-row=let]");
const grip = keep.querySelector(".grip");
const picture = swap.querySelector(".vig");
let fixed = true, touched = false;

function order(isFixed, animate = true) {
  const before = [keep, allow].map((li) => li.getBoundingClientRect().top);
  fixed = isFixed;
  list.append(...(fixed ? [keep, allow] : [allow, keep]));
  [...list.children].forEach((li, i) => {
    li.querySelector("em").textContent = i + 1;
    li.classList.toggle("hit", i === 0);
    li.classList.toggle("dead", i === 1 && !fixed);
    const mark = li.querySelector("mark");
    mark.hidden = i === 1 && fixed;
    mark.textContent = i ? "Never read" : "Guard stops here";
  });
  grip.ariaLabel = fixed ? "Move this line back to the bottom" : "Move line 2 to the top";
  picture.classList.toggle("in", !fixed);
  picture.classList.toggle("out", fixed);
  picture.ariaLabel = fixed ? "The server room door is closed and Sam stays outside." : "Sam walks through the open server room door.";
  $("end").classList.toggle("wait", !fixed);
  if (animate && !calm) {
    [keep, allow].forEach((li, i) => li.animate(
      [{ transform: `translateY(${before[i] - li.getBoundingClientRect().top}px)` }, { transform: "none" }],
      { duration: 420, easing: "cubic-bezier(.2,.8,.3,1)" }));
  }
}
order(false, false);

grip.onpointerdown = (e) => {
  touched = true;
  const from = e.clientY;
  let moved = 0;
  grip.setPointerCapture(e.pointerId);
  keep.classList.add("held");
  grip.onpointermove = (m) => {
    moved = m.clientY - from;
    keep.style.transform = `translateY(${moved}px)`;
  };
  grip.onpointerup = grip.onpointercancel = (up) => {
    grip.onpointermove = grip.onpointerup = grip.onpointercancel = null;
    const far = up.type === "pointerup" && Math.abs(moved) > 45 && (moved < 0) !== fixed;
    const click = up.type === "pointerup" && Math.abs(moved) < 6;
    if (far || click) order(!fixed);
    keep.style.transform = "";
    keep.classList.remove("held");
  };
};
/* Anyone who reaches the handle is about to use it, so don’t move it for them. */
grip.onfocus = () => (touched = true);
grip.onkeydown = (e) => {
  if (["Enter", " ", "ArrowUp", "ArrowDown"].includes(e.key)) {
    e.preventDefault();
    touched = true;
    order(!fixed);
    grip.focus();
  }
};
$("jump").onclick = () => {
  $("turn").scrollIntoView({ behavior: calm ? "auto" : "smooth" });
  grip.focus({ preventScroll: true });
};
/* Visitors who only scroll still see the fix. */
new IntersectionObserver(async ([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  await wait(5000);
  if (!touched) order(true);
}, { threshold: 0.7 }).observe(swap);

/* The brass line fills in as the story is read. */
const shine = document.querySelector(".shine");
if (!calm && shine.getClientRects().length) {
  const length = shine.getTotalLength();
  shine.style.strokeDasharray = length;
  const draw = () => {
    const box = shine.ownerSVGElement.getBoundingClientRect();
    const t = Math.min(1, Math.max(0, (innerHeight * 0.85 - box.top) / (box.height * 1.05)));
    // Both ends run far past the page edge for wide screens, so skip those parts.
    shine.style.strokeDashoffset = t === 1 ? 0 : length - 1080 - t * (length - 2180);
  };
  addEventListener("scroll", draw, { passive: true });
  addEventListener("resize", draw);
  draw();
}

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
const FIRST = ["ACL001", "MGT001", "MGT006"];

/* The real program, in the browser. */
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
const python = () => (loading ??= start().catch((error) => { loading = null; throw error; }));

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

const own = document.querySelector(".own");
let pasted = false;

function item(f) {
  const [title, why] = PLAIN[f.rule];
  const li = document.createElement("li"), em = document.createElement("em"), box = document.createElement("div");
  const p = document.createElement("p"), strong = document.createElement("strong"), fix = document.createElement("p");
  em.textContent = `Line ${f.line}`;
  strong.textContent = title;
  p.append(strong, " ", typeof why === "function" ? why(f.message) : why);
  fix.className = "fix";
  fix.textContent = f.fix;
  box.append(p, fix);
  li.append(em, box);
  return li;
}

async function check() {
  if (pasted && !$("source").value.trim()) {
    $("status").textContent = "Paste some settings first, then check them.";
    $("source").focus();
    return;
  }
  $("check").disabled = true;
  $("status").textContent = "Starting the program. The first time takes a few seconds.";
  try {
    const runtime = await python();
    const text = pasted ? $("source").value : await router("before");
    const found = JSON.parse(runtime.globals.get("web_audit")(text));
    const rank = (f) => (FIRST.indexOf(f.rule) + 1 || 99);
    found.sort((a, b) => rank(a) - rank(b));
    $("count").innerHTML = `<b>${found.length}</b>${found.length === 1 ? "problem" : "problems"}`;
    const show = (all) => {
      $("found").replaceChildren(...(all ? found : found.slice(0, 3)).map(item));
      $("all").hidden = all || found.length <= 3;
      $("all").textContent = `Show all ${found.length}`;
    };
    show(false);
    $("all").onclick = () => { show(true); $("found").tabIndex = -1; $("found").focus({ preventScroll: true }); };
    $("status").textContent = found.length
      ? "Just checked by the program on this page. The shaded line under each problem is the fix."
      : "Just checked. None of the 25 rules found a problem.";
  } catch (error) {
    console.error(error);
    $("status").textContent = "The program could not start. Check your connection and try again.";
  }
  $("check").disabled = false;
}
$("check").onclick = check;
$("paste").onclick = () => {
  pasted = !pasted;
  own.hidden = !pasted;
  $("lines").hidden = pasted;
  $("paste").textContent = pasted ? "Use the office router" : "Paste your own";
  if (pasted) $("source").focus();
  else check();
};
/* Fetch Python early once the visitor is close, so the button feels quick. */
new IntersectionObserver(([entry], observer) => {
  if (!entry.isIntersecting) return;
  observer.disconnect();
  python().catch(() => {});
}, { rootMargin: "400px" }).observe($("tool"));

$("trace").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  $("traced").textContent = "Starting the program.";
  try {
    const runtime = await python();
    const r = JSON.parse(runtime.globals.get("web_trace")(await router(form.router.value),
      form.source.value, form.destination.value, form.port.value));
    $("traced").textContent = r.error ? `Check the details: ${r.error}.`
      : `${r.action === "permit" ? "Permitted" : "Denied"} by ${r.text}`;
  } catch (error) {
    console.error(error);
    $("traced").textContent = "The program could not start. Check your connection and try again.";
  }
};
