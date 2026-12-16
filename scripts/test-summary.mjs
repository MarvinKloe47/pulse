import {readFile,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
const report=JSON.parse(await readFile('test-results/browser-results.json','utf8'));
function collect(suites){return suites.flatMap(s=>[...(s.specs??[]).flatMap(spec=>spec.tests.map(t=>({name:spec.title,project:t.projectName,status:t.results.at(-1)?.status,annotations:t.annotations}))),...collect(s.suites??[])]);}
const summary={date:new Date().toISOString(),sourceCommit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),stats:report.stats,tests:collect(report.suites)};
await writeFile(process.argv[2]??'tests/integration/results-browser-current.json',JSON.stringify(summary,null,2)+'\n');
console.log(JSON.stringify({expected:report.stats.expected,unexpected:report.stats.unexpected,skipped:report.stats.skipped}));
if(report.stats.unexpected||report.errors.length)process.exitCode=1;
