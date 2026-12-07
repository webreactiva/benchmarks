const fs = require('fs');
const input = fs.readFileSync('incidencias.jsonl', 'utf8');
const lines = input.split('\n').filter(l => l.trim());

const areasList = [
    'windows-os', 'sandbox', 'app-server', 'connectivity', 'TUI', 'session', 
    'rate-limits', 'tool-calls', 'browser', 'remote', 'model-behavior', 
    'performance', 'mcp', 'auth', 'context', 'subagent', 'config', 'computer-use'
];

const results = lines.map(line => {
    const issue = JSON.parse(line);
    const text = (issue.titulo + ' ' + issue.texto).toLowerCase();
    const id = issue.id;
    
    let type = 'bug';
    if (text.includes('feature') || text.includes('would like to see') || text.includes('enhancement') || text.includes('add support')) {
        type = 'enhancement';
    } else if (text.includes('documentation') || text.includes('document supported')) {
        type = 'documentation';
    }

    let surface = 'app';
    if (text.includes('cli') || text.includes('tui') || text.includes('codex-cli')) {
        surface = 'CLI';
    } else if (text.includes('extension')) {
        surface = 'extension';
    } else if (text.includes('web') || text.includes('browser') || text.includes('codex-web')) {
        surface = 'codex-web';
    } else if (text.includes('ios') || text.includes('android') || text.includes('iphone')) {
        surface = 'iOS';
    } else if (text.includes('app') || text.includes('desktop')) {
        surface = 'app';
    }

    const areas = [];
    if (text.includes('windows')) areas.push('windows-os');
    if (text.includes('sandbox') || text.includes('permission_profile')) areas.push('sandbox');
    if (text.includes('app-server') || text.includes('daemon')) areas.push('app-server');
    if (text.includes('connect') || text.includes('connectivity') || text.includes('network')) areas.push('connectivity');
    if (text.includes('tui')) areas.push('TUI');
    if (text.includes('session') || text.includes('thread')) areas.push('session');
    if (text.includes('limit') || text.includes('rate')) areas.push('rate-limits');
    if (text.includes('tool') || text.includes('exec_command')) areas.push('tool-calls');
    if (text.includes('browser') || text.includes('cookies')) areas.push('browser');
    if (text.includes('remote')) areas.push('remote');
    if (text.includes('model') || text.includes('behavior')) areas.push('model-behavior');
    if (text.includes('performance') || text.includes('slow') || text.includes('crash')) areas.push('performance');
    if (text.includes('mcp')) areas.push('mcp');
    if (text.includes('auth') || text.includes('login') || text.includes('authorize')) areas.push('auth');
    if (text.includes('context')) areas.push('context');
    if (text.includes('subagent')) areas.push('subagent');
    if (text.includes('config') || text.includes('settings')) areas.push('config');
    if (text.includes('computer-use') || text.includes('work mode')) areas.push('computer-use');

    return JSON.stringify({ id, tipo: type, superficie: surface, areas });
});

fs.writeFileSync('clasificacion.jsonl', results.join('\n'));
