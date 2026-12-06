// Everything on the homepage apart from the projects, which come from src/content/projects/.
// A project, a timeline stop and a tool row each name the threads they use, and the lines
// route themselves to match. Keep exactly four threads; rename and recolour them freely.

export const threads = [
  { id: 'apps', name: 'Apps & front end', short: 'Apps', color: '#FF5D4D' },
  { id: 'cloud', name: 'Back end & cloud', short: 'Cloud', color: '#FFBC1F' },
  { id: 'engine', name: 'Game engines', short: 'Engines', color: '#FF8FD4' },
  { id: 'ai', name: 'AI & agents', short: 'AI', color: '#2FE0BC' },
] as const;

export type ThreadId = (typeof threads)[number]['id'];

// The name is drawn on two lines, woven through by the threads
export const nameLines = ['Deen', 'Al Eusuf'];

export const intro =
  'I’m a final-year computer science student in Singapore who builds software end to end: the app you use, the cloud service behind it, the AI that makes it smarter and, from game development, C++ that runs in real time. Four threads run through my work. Follow them down.';

export const about = {
  // [[thread-id|words]] underlines those words in that thread's colour
  statement:
    'I care about the whole route a feature takes: [[apps|the screen you touch]], [[cloud|the service and infrastructure behind it]], [[ai|the models and agents that make it smarter]] and [[engine|the systems that have to keep up in real time]].',
  // A path under public/, e.g. '/me.jpg'. Empty shows the animated placeholder.
  portrait: '',
  facts: [
    ['Based in', 'Singapore'],
    ['Right now', 'AI Software Engineer Intern, GovTech'],
    ['Looking for', 'Software engineering roles from May 2027'],
  ],
};

// Oldest first: following the line down moves you forward in time
export const path: { when: string; title: string; place: string; text: string; threads: ThreadId[] }[] = [
  {
    when: '2018',
    title: 'Diploma in Computer Engineering',
    place: 'Singapore Polytechnic',
    text: 'Java, object-oriented design and my first applications.',
    threads: ['apps'],
  },
  {
    when: '2020',
    title: 'Software Engineer Intern',
    place: 'PSA Corporation',
    text: 'Built a Java and MySQL inventory system for port CCTV equipment, replacing manual logging with full traceability across 200+ assets.',
    threads: ['apps', 'cloud'],
  },
  {
    when: '2023',
    title: 'B.S. Computer Science in Real-Time Interactive Simulation',
    place: 'Singapore Institute of Technology and DigiPen',
    text: 'Technical lead on two custom C++ engines: Saving Huey, with a Lua scripting API for designers, and The Final Act.',
    threads: ['engine', 'apps'],
  },
  {
    when: '2026',
    title: 'AI Software Engineer Intern',
    place: 'GovTech, deployed to the Ministry of Manpower',
    text: 'Built an AI-assisted budget review platform on AWS that helped cut audit turnaround from about two months to one week.',
    threads: ['apps', 'cloud', 'ai'],
  },
  {
    when: 'Next',
    title: 'Your team?',
    place: 'Available from May 2027',
    text: 'All four lines are ready to run through it.',
    threads: ['apps', 'cloud', 'engine', 'ai'],
  },
];

export const toolbox: Record<ThreadId, string[]> = {
  apps: ['TypeScript', 'React', 'Kotlin', 'Jetpack Compose', 'Java'],
  cloud: ['Python', 'FastAPI', 'AWS', 'Docker', 'GitLab CI/CD'],
  engine: ['C++20', 'ECS', 'Lua', 'Premake', 'Tracy'],
  ai: ['Amazon Bedrock', 'LangGraph', 'Tool calling', 'MediaPipe', 'Agent evals'],
};

export const contact = {
  heading: 'Let’s connect',
  text: 'Tell me about the role, the project or the odd idea.',
};
