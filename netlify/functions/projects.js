// Netlify Function: projects  (v213)
//
// The Projects page's one address. See netlify/lib/projects.js for the shape of a project
// and for why this is a separate function from kpi-store (short version: it cannot reach
// the weekly/monthly/quarterly data, by construction).
//
//   GET  ?list=1          every project, newest work first
//   GET  ?project=<id>    one project
//   GET  ?file=<id>       one file's bytes, with its own content type — this is the src of
//                         an <img>, the data of an <object>, and the scene a board loads
//   POST ?upload=1&name=&mime=   raw bytes in the body (4 MB cap) -> { file:{id,name,mime,size} }
//   POST { project:{…} }  save one project, whole. The page always holds the whole project,
//                         so a partial write can never half-erase a board.
//   POST { stepLink:{ projectId, stepId, done?, title?, due?, week?, day?, slot?, check?, addCheck?, delCheck?, del? } }
//                         v214: the weekly plan's door.
//         The WEEKLY page calls this, and it is deliberately the narrowest thing that could
//         work: it can tick one step off, and it can note which week and day that step has
//         been pulled into, and its checklist (v222). It cannot reach the project's name, its
//         columns, any other step, or this step's title, notes, files, tags, due date,
//         urgency or stage. The weekly page never sends a whole project, so it can never
//         overwrite a board with a stale copy of one. v227: and its due date, because the
//         due date is what puts a step on a day of the week. v253: and `del` — the board's
//         own soft delete (del:true, the step kept) and its Undo (false), from the daily page.
//   POST { addStep:{ projectId, title, id? } }
//                         v227: a Buffer task handed to a project — one new step, title
//         only, in the To do stage. Adds; never edits or removes anything.
//
//   POST { projectLink:{ projectId, targetDate?, goal?, done?, archived? } }
//                         v375: the Quarterly page's door, as narrow as the weekly one.
//
// There is no delete route. Archiving a project and flagging a step are ordinary saves.
import { cleanProject, listProjects, readProject, writeProject, readFile, writeFile, applyStepTitle,
         applyStepDone, applyStepDue, applyStepWeek, applyDayIsDate, placedOn, applyStepDel, applyStepCheck, applyAddStep, applyStepAddCheck, applyStepDelCheck, applyProjectLink,
         newId, clip, json, CAP, MIMES } from "../lib/projects.js";

export default async (req) => {
  const url = new URL(req.url);

  if (req.method === "GET") {
    const fid = clip(url.searchParams.get("file") || "", 40);
    if (fid) {
      const blob = await readFile(fid);
      if (!blob || !blob.data) return new Response("Not found", { status: 404 });
      const meta = blob.metadata || {};
      const mime = MIMES.includes(meta.mime) ? meta.mime : "application/octet-stream";
      const name = clip(meta.name || "file", 160).replace(/[^\w. -]/g, "_");
      // text has to say its encoding or a browser guesses, and a .md full of curly quotes
      // and em-dashes comes back as mojibake
      const ctype = /^text\//.test(mime) ? mime + "; charset=utf-8" : mime;
      return new Response(blob.data, {
        headers: {
          "Content-Type": ctype,
          // inline, so a picture shows and a PDF opens in the page rather than downloading
          "Content-Disposition": 'inline; filename="' + name + '"',
          // the bytes behind an id never change — a new drawing gets a new id
          "Cache-Control": "private, max-age=31536000, immutable",
        },
      });
    }
    const pid = clip(url.searchParams.get("project") || "", 40);
    if (pid) {
      const project = await readProject(pid);
      if (!project) return json({ error: "No such project" }, 404);
      return json({ ok: true, project });
    }
    if (url.searchParams.get("list") === "1") {
      return json({ ok: true, projects: await listProjects(), fetchedAt: new Date().toISOString() });
    }
    return json({ error: "Ask for ?list=1, ?project=<id> or ?file=<id>" }, 400);
  }

  if (req.method === "POST") {
    // ---- a file's bytes. Raw body, because base64 in JSON costs a third more of a budget
    // that is already the tightest thing here.
    if (url.searchParams.get("upload") === "1") {
      const mime = clip(url.searchParams.get("mime") || "", 120);
      if (!MIMES.includes(mime)) {
        return json({ error: "That kind of file cannot be stored here. Images, SVG, PDF and .excalidraw files can." }, 415);
      }
      const name = clip(url.searchParams.get("name") || "file", 160);
      let bytes;
      try { bytes = await req.arrayBuffer(); }
      catch { return json({ error: "Could not read the file" }, 400); }
      if (!bytes || !bytes.byteLength) return json({ error: "That file is empty" }, 400);
      if (bytes.byteLength > CAP.fileBytes) {
        return json({ error: "That file is " + Math.round(bytes.byteLength / 1048576 * 10) / 10 +
          " MB. Four is the most that fits — export the drawing smaller, or split the PDF." }, 413);
      }
      const fid = newId("f_");
      await writeFile(fid, bytes, { mime, name });
      return json({ ok: true, file: { id: fid, name, mime, size: bytes.byteLength } });
    }

    let body;
    try { body = await req.json(); }
    catch { return json({ error: "Bad JSON" }, 400); }

    // v214: one step's done-state, or its note of which week it was pulled into. Read,
    // change that ONE step, clean, write — the whole project never travels from the caller.
    if (body.stepLink && body.stepLink.projectId && body.stepLink.stepId) {
      const pid = clip(body.stepLink.projectId, 40), sid = clip(body.stepLink.stepId, 40);
      const project = await readProject(pid);
      if (!project) return json({ error: "No such project" }, 404);
      let changed = false;
      if ("done" in body.stepLink) changed = !!applyStepDone(project, sid, body.stepLink.done) || changed;
      // v253: deleted (true) or put back (false) — and a deleted step takes nothing else
      if ("del" in body.stepLink) changed = !!applyStepDel(project, sid, body.stepLink.del) || changed;
      // v301: the step's wording, fixed from the weekly planner or the daily page
      if ("title" in body.stepLink) changed = !!applyStepTitle(project, sid, body.stepLink.title) || changed;
      if ("due" in body.stepLink) changed = !!applyStepDue(project, sid, body.stepLink.due) || changed;
      if ("week" in body.stepLink) {
        const wasOn = placedOn((project.steps || []).find((x) => x.id === sid));
        changed = !!applyStepWeek(project, sid, body.stepLink.week, body.stepLink.day, body.stepLink.slot) || changed;
        if (!("due" in body.stepLink)) changed = !!applyDayIsDate(project, sid, wasOn) || changed;   // v397
      }
      // v218: { check: { id, done } } — one checklist item, ticked from the weekly plan
      if (body.stepLink.check && body.stepLink.check.id) {
        changed = !!applyStepCheck(project, sid, clip(body.stepLink.check.id, 40), body.stepLink.check.done) || changed;
      }
      // v222: one item added to, or removed from, that step's checklist
      if (body.stepLink.addCheck && body.stepLink.addCheck.text) {
        const a = body.stepLink.addCheck;
        changed = !!applyStepAddCheck(project, sid, a.text, clip(a.id || "", 40), a.index) || changed;
      }
      if (body.stepLink.delCheck && body.stepLink.delCheck.id) {
        changed = !!applyStepDelCheck(project, sid, clip(body.stepLink.delCheck.id, 40)) || changed;
      }
      // nothing to say is not a reason to write — a no-op must not bump lastUpdated
      if (!changed) return json({ ok: true, step: null, unchanged: true });
      const cleaned = cleanProject(project);
      if (!cleaned) return json({ error: "That project could not be saved" }, 500);
      await writeProject(cleaned);
      return json({ ok: true, step: (cleaned.steps || []).find((x) => x.id === sid) || null });
    }

    if (body.projectLink && body.projectLink.projectId) {
      const project = await readProject(clip(body.projectLink.projectId, 40));
      if (!project) return json({ error: "No such project" }, 404);
      if (!applyProjectLink(project, body.projectLink)) return json({ ok: true, unchanged: true });
      const cleaned = cleanProject(project);
      if (!cleaned) return json({ error: "That project could not be saved" }, 500);
      await writeProject(cleaned);
      return json({ ok: true, lastUpdated: cleaned.lastUpdated });
    }

    if (body.addStep && body.addStep.projectId && body.addStep.title) {
      const pid = clip(body.addStep.projectId, 40);
      const project = await readProject(pid);
      if (!project) return json({ error: "No such project" }, 404);
      const step = applyAddStep(project, body.addStep.title, clip(body.addStep.id || "", 40));
      if (!step) return json({ ok: true, step: null, unchanged: true });
      const cleaned = cleanProject(project);
      if (!cleaned) return json({ error: "That project could not be saved" }, 500);
      await writeProject(cleaned);
      return json({ ok: true, step: (cleaned.steps || []).find((x) => x.id === step.id) || null });
    }

    if (body.project) {
      const project = cleanProject(body.project);
      if (!project) return json({ error: "A project needs an id and a name" }, 400);
      // v299: the day a project was archived is the server's to say, never the caller's. The
      // nightly clear-out deletes on that date, so a back-dated one in a save (a wrong clock, a
      // stale copy, a bug) would have had the project removed the next morning.
      const stored = await readProject(project.id);
      // v299: the Projects page sends `base`, the lastUpdated it loaded. The page keeps a whole
      // project in memory and saves it whole, so a tab left open used to put its old copy back
      // over steps ticked, added or re-dated from Weekly, Daily, the calendar or Grok. A save
      // based on an older copy is refused; a caller that sends no base behaves as before.
      if (typeof body.base === "string" && ((stored && stored.lastUpdated) || "") !== body.base) {
        return json({ ok: false, conflict: true, lastUpdated: (stored && stored.lastUpdated) || "",
          error: "This project was changed somewhere else after this page loaded it." }, 409);
      }
      if (project.archived) {
        project.archivedAt = (stored && stored.archived && /^\d{4}-\d{2}-\d{2}T/.test(stored.archivedAt || "")) ? stored.archivedAt : new Date().toISOString();
      }
      await writeProject(project);
      return json({ ok: true, project });
    }
    return json({ error: "Send { project: … }, { stepLink: … } or { addStep: … }, or POST ?upload=1 with the bytes" }, 400);
  }

  return new Response("Method not allowed", { status: 405 });
};
