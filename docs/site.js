// The audit itself is the Python package in /iosaudit. This file only draws the results.
import { loadPyodide } from "https://cdn.jsdelivr.net/npm/pyodide@314.0.8/pyodide.mjs";

const BRIDGE = `
import json
from iosaudit.acl import Packet, access_lists, parse_port, to_int
from iosaudit.checks import audit
from iosaudit.parser import parse

def web_audit(text):
    config = parse(text)
    findings = [
        {"rule": f.rule, "severity": f.severity.name.lower(), "line": f.line,
         "message": f.message, "fix": f.fix}
        for f in audit(config)
    ]
    return json.dumps({"findings": findings, "acls": list(access_lists(config))})

def web_trace(text, acl, protocol, source, destination, port):
    try:
        packet = Packet(protocol, to_int(source.strip()), to_int(destination.strip()),
                        destination_port=parse_port(port.strip() or "0"))
        rule = access_lists(parse(text))[acl].first_match(packet)
    except (KeyError, ValueError) as error:
        return json.dumps({"error": str(error)})
    if rule is None:
        return json.dumps({"action": "deny", "line": 0, "text": "the implicit deny at the end"})
    return json.dumps({"action": rule.action, "line": rule.line, "text": rule.text})
`;

const $ = (id) => document.getElementById(id);
const el = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};
const LEVELS = ["high", "medium", "low"];
const hidden = new Set();
let python, findings = [], current = -1;

function draw() {
  const byLine = Map.groupBy
    ? Map.groupBy(findings, (f) => f.line)
    : findings.reduce((m, f) => m.set(f.line, [...(m.get(f.line) || []), f]), new Map());
  $("listing").replaceChildren(...$("source").value.replace(/\s+$/, "").split("\n").map((text, i) => {
    const shown = (byLine.get(i + 1) || []).filter((f) => !hidden.has(f.severity));
    const row = el("li", shown.length ? "bad" : "");
    row.id = `L${i + 1}`;
    row.append(el("span", "n", i + 1), el("code", "", text || " "));
    for (const f of shown) {
      const note = el("div", `note ${f.severity}`);
      note.append(el("strong", "", f.severity[0].toUpperCase() + f.severity.slice(1)), ` ${f.message}`,
        el("span", "", `Fix: ${f.fix}`));
      row.append(note);
    }
    return row;
  }));
  current = -1;
  $("next").hidden = !document.querySelector(".note");
}

function audit() {
  if (!python) return draw();
  const data = JSON.parse(python.globals.get("web_audit")($("source").value));
  findings = data.findings;
  hidden.clear();
  draw();

  const total = findings.length;
  $("verdict").textContent = total ? `${total} problem${total > 1 ? "s" : ""} found` : "No problems found";
  $("status").textContent = total ? "Untick a level to hide it." : "None of the 25 rules matched this config.";
  $("filters").hidden = !total;
  $("filters").replaceChildren(...LEVELS.map((level) => {
    const label = el("label", level), box = el("input");
    box.type = "checkbox";
    box.checked = true;
    box.onchange = () => { box.checked ? hidden.delete(level) : hidden.add(level); draw(); };
    label.append(box, el("b", "", findings.filter((f) => f.severity === level).length), level);
    return label;
  }));

  const form = $("trace"), chosen = form.acl.value;
  form.acl.replaceChildren(...data.acls.map((name) => new Option(name)));
  form.acl.value = data.acls.includes(chosen) ? chosen
    : data.acls.includes("STAFF-IN") ? "STAFF-IN" : data.acls[0] || "";
  form.querySelector("button").disabled = !data.acls.length;
  $("result").replaceChildren(data.acls.length ? "" : "This config has no access lists.");
}

function editing(on) {
  $("source").hidden = !on;
  $("listing").hidden = on;
  $("toggle").textContent = on ? "Audit this config" : "Edit this config";
  if (on) $("source").focus();
}

async function loadSample(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(path);
  $("source").value = await response.text();
  editing(false);
  $("toggle").textContent = "Paste your own";
  audit();
}

$("sample").onchange = (event) => loadSample(event.target.value);
$("toggle").onclick = () => {
  if ($("source").hidden) {
    if ($("sample").value) $("source").select();
    editing(true);
    if ($("sample").value) $("source").select();
  } else {
    editing(false);
    audit();
  }
};
$("source").oninput = () => { $("sample").value = ""; };
$("next").onclick = () => {
  const notes = [...document.querySelectorAll(".note")];
  document.querySelector(".note.now")?.classList.remove("now");
  current = (current + 1) % notes.length;
  notes[current].classList.add("now");
  const row = notes[current].closest("li"), list = $("listing");
  list.scrollTop = row.offsetTop - list.offsetTop - 60;
};
$("trace").onsubmit = (event) => {
  event.preventDefault();
  const f = event.target;
  const r = JSON.parse(python.globals.get("web_trace")($("source").value, f.acl.value,
    f.protocol.value, f.source.value, f.destination.value, f.port.value));
  if (r.error) return void ($("result").textContent = `Check the packet details: ${r.error}.`);
  const verdict = el("strong", r.action === "permit" ? "low" : "high", r.action === "permit" ? "Permitted" : "Denied");
  $("result").replaceChildren(verdict, r.line ? ` by line ${r.line}: ${r.text}` : ` by ${r.text}.`);
};

await loadSample($("sample").value);
$("verdict").textContent = "Starting Python";
$("status").textContent = "The first visit takes a few seconds.";
try {
  const runtime = await loadPyodide();
  runtime.FS.mkdir("iosaudit");
  runtime.FS.writeFile("iosaudit/__init__.py", "");
  for (const name of ["parser", "acl", "checks"]) {
    const response = await fetch(`iosaudit/${name}.py`);
    if (!response.ok) throw new Error(name);
    runtime.FS.writeFile(`iosaudit/${name}.py`, await response.text());
  }
  runtime.runPython(BRIDGE);
  python = runtime;
  audit();
} catch (error) {
  console.error(error);
  $("verdict").textContent = "Python did not start";
  $("status").textContent = "Check your connection and reload the page. The command-line version works offline.";
}
