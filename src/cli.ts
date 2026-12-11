import { createRegistry } from "./index.js";

const [cmd, sourceId, ...rest] = process.argv.slice(2);
const registry = createRegistry({ logger: { debug: console.debug, warn: console.warn } });

const usage = () => console.log("usage: cli sources | search <src> <q> | details <src> <url> | chapters <src> <url> | read <src> <url> | test <src>");

try {
  if (cmd === "sources") console.table(registry.list().map(({ id, name, version, baseUrl }) => ({ id, name, version, baseUrl })));
  else if (cmd === "search") console.log(JSON.stringify(await registry.get(sourceId).search(rest.join(" "), 1), null, 2));
  else if (cmd === "details") console.log(JSON.stringify(await registry.get(sourceId).getNovelDetails(rest[0]), null, 2));
  else if (cmd === "chapters") console.table((await registry.get(sourceId).getChapterList(rest[0])).slice(0, 20));
  else if (cmd === "read") console.log((await registry.get(sourceId).getChapterContent(rest[0])).paragraphs.join("\n\n"));
  else if (cmd === "test") {
    const rep = await registry.get(sourceId).selfTest();
    console.table(rep.steps);
    console.log("health:", registry.health.status(sourceId), registry.health.forSource(sourceId));
  } else usage();
} catch (e) {
  console.error((e as Error).message);
  process.exitCode = 1;
}
