<script lang="ts">
  import { base } from '$app/paths';
  import {
    ArrowLeft,
    Circle,
    Download,
    MessageSquare,
    Mic,
    Play,
    Save,
    Settings,
    Square,
    Type
  } from '@lucide/svelte';

  const levels = [
    {
      level: 1,
      title: 'URL Shortener',
      duration: '35 min',
      difficulty: 'Beginner',
      focus: ['Requirements', 'Architecture', 'Scalability']
    },
    {
      level: 2,
      title: 'News Feed',
      duration: '45 min',
      difficulty: 'Intermediate',
      focus: ['Data model', 'Fanout', 'Read path']
    },
    {
      level: 3,
      title: 'Collaborative Docs',
      duration: '60 min',
      difficulty: 'Advanced',
      focus: ['Realtime', 'Storage', 'Failure handling']
    }
  ];

  const transcriptItems = [
    { at: '03:14', text: 'I would start with the write path and separate redirects from analytics.' },
    { at: '04:02', text: 'Would it be fair to assume custom aliases are a lower-volume feature?', status: 'AI answered' },
    { at: '05:28', text: 'The cache sits in front of the metadata store for hot short codes.' }
  ];
</script>

<svelte:head>
  <title>Style Guide | Interview Prep</title>
</svelte:head>

<main class="ds-page">
  <div class="ds-shell">
    <header class="ds-topbar">
      <div>
        <a class="ds-button ds-button-ghost" href={`${base}/`}>
          <ArrowLeft size={17} />
          Back to app
        </a>
        <p class="ds-kicker">Interview Prep UI system</p>
        <h1 class="ds-title">Design template</h1>
      </div>
      <div class="ds-chip-row">
        <span class="ds-status ds-status-ready">OpenAI ready</span>
        <span class="ds-status ds-status-pending">Mic asks on start</span>
        <span class="ds-status ds-status-missing">Deepgram missing</span>
      </div>
    </header>

    <p class="ds-subtitle">
      A flat technical visual direction for the simulator: crisp borders, square panels,
      mono labels, diagram-first workspace, and compact overlays instead of heavy sidebars.
    </p>

    <section class="ds-section">
      <header class="ds-section-header">
        <div>
          <span class="ds-kicker">Foundation</span>
          <h2>Color, type, and spacing</h2>
        </div>
      </header>
      <div class="ds-grid">
        <article class="ds-card ds-card-strong">
          <div class="ds-card-header">
            <h3>Typography</h3>
            <span class="ds-meta">Sans + mono</span>
          </div>
          <p>Heavy Space Grotesk headings, smaller body copy, and JetBrains Mono only for code-like details.</p>
          <pre class="ds-code">--ds-font-sans: Space Grotesk
--ds-font-mono: JetBrains Mono</pre>
        </article>
        <article class="ds-card">
          <div class="ds-card-header">
            <h3>Palette</h3>
            <span class="ds-meta">Monochrome + neon</span>
          </div>
          <div class="ds-palette">
            <span class="ds-swatch" style="--swatch: #111111;">Ink #111111</span>
            <span class="ds-swatch" style="--swatch: #ffffff;">Panel #ffffff</span>
            <span class="ds-swatch" style="--swatch: #00c875;">Accent #00c875</span>
            <span class="ds-swatch" style="--swatch: #006bff;">Signal blue #006bff</span>
          </div>
        </article>
        <article class="ds-card">
          <div class="ds-card-header">
            <h3>Surface rules</h3>
            <span class="ds-meta">Flat / no shadow</span>
          </div>
          <p>Cards are square, evenly bordered, and tight. Depth comes from hierarchy, gridlines, and contrast instead of shadows.</p>
        </article>
      </div>
    </section>

    <section class="ds-section">
      <header class="ds-section-header">
        <div>
          <span class="ds-kicker">Core controls</span>
          <h2>Buttons, forms, toolbar</h2>
        </div>
      </header>
      <div class="ds-grid-2">
        <article class="ds-card">
          <h3>Actions</h3>
          <div class="ds-chip-row">
            <button class="ds-button ds-button-primary"><Play size={16} />Start level</button>
            <button class="ds-button ds-button-accent"><Mic size={16} />Run setup test</button>
            <button class="ds-button"><Save size={16} />Save</button>
            <button class="ds-button ds-button-icon" title="Download"><Download size={16} /></button>
            <button class="ds-button ds-button-ghost"><Settings size={16} />Setup</button>
          </div>
        </article>
        <article class="ds-card">
          <h3>Form</h3>
          <div class="ds-form">
            <label class="ds-field">
              <span class="ds-label">OpenAI API key</span>
              <input placeholder="Saved" type="password" />
            </label>
            <label class="ds-field">
              <span class="ds-label">Interviewer persona</span>
              <select>
                <option>Realistic interviewer</option>
                <option>Helpful tutor</option>
                <option>Strict interviewer</option>
              </select>
            </label>
          </div>
        </article>
        <article class="ds-card">
          <h3>Toolbar</h3>
          <div class="ds-toolbar" aria-label="Drawing tools">
            <button class="ds-tool ds-tool-active" title="Box"><Square size={17} /></button>
            <button class="ds-tool" title="Circle"><Circle size={17} /></button>
            <button class="ds-tool" title="Text"><Type size={17} /></button>
            <button class="ds-tool" title="Message"><MessageSquare size={17} /></button>
          </div>
        </article>
        <article class="ds-card">
          <h3>Status chips</h3>
          <div class="ds-chip-row">
            <span class="ds-status ds-status-ready">Ready</span>
            <span class="ds-status ds-status-pending">Pending</span>
            <span class="ds-status ds-status-missing">Missing</span>
          </div>
        </article>
      </div>
    </section>

    <section class="ds-section">
      <header class="ds-section-header">
        <div>
          <span class="ds-kicker">Level select</span>
          <h2>Cards and readiness</h2>
        </div>
      </header>
      <div class="ds-grid">
        {#each levels as level}
          <article class="ds-card ds-level-card">
            <div class="ds-card-header">
              <span class="ds-level-number">Level {level.level}</span>
              <span class="ds-meta">{level.duration}</span>
            </div>
            <h3>{level.title}</h3>
            <p>{level.difficulty} system design practice with focused evaluation criteria.</p>
            <ul class="ds-level-focus">
              {#each level.focus as item}
                <li>{item}</li>
              {/each}
            </ul>
            <button class="ds-button ds-button-primary">
              <Play size={16} />
              Start Level {level.level}
            </button>
          </article>
        {/each}
      </div>
    </section>

    <section class="ds-section">
      <header class="ds-section-header">
        <div>
          <span class="ds-kicker">Interview workspace</span>
          <h2>Diagram-first composition</h2>
        </div>
      </header>
      <div class="ds-interview-shell">
        <div class="ds-interview-top">
          <div>
            <span class="ds-label">Voice capture on</span>
            <strong>Design a URL shortening service for 100M monthly active users.</strong>
          </div>
          <div class="ds-row">
            <span class="ds-meta">34:12</span>
            <button class="ds-button ds-button-primary">Finish</button>
          </div>
        </div>
        <aside class="ds-side-tools">
          <button class="ds-tool ds-tool-active" title="Box"><Square size={17} /></button>
          <button class="ds-tool" title="Circle"><Circle size={17} /></button>
          <button class="ds-tool" title="Text"><Type size={17} /></button>
          <button class="ds-tool" title="Save"><Save size={17} /></button>
        </aside>
        <section class="ds-board">
          <div class="ds-node" style="left: 7%; top: 24%;">
            <strong>Clients</strong>
            <span>web / mobile</span>
          </div>
          <div class="ds-node" style="left: 36%; top: 20%;">
            <strong>Public API</strong>
            <span>auth, validation</span>
          </div>
          <div class="ds-node ds-node-circle" style="left: 67%; top: 35%;">
            <strong>Cache</strong>
          </div>
          <div class="ds-edge" style="left: 23%; top: 34%; width: 17%; transform: rotate(-2deg);"></div>
          <div class="ds-edge" style="left: 51%; top: 35%; width: 19%; transform: rotate(13deg);"></div>
          <span class="ds-edge-label" style="left: 28%; top: 29%;">HTTPS</span>
          <span class="ds-edge-label" style="left: 55%; top: 29%;">read path</span>
          <button class="ds-interviewer-pill">
            <MessageSquare size={17} />
            Interviewer answered
          </button>
        </section>
      </div>
    </section>

    <section class="ds-section">
      <header class="ds-section-header">
        <div>
          <span class="ds-kicker">Overlays</span>
          <h2>Interviewer, transcript, review</h2>
        </div>
      </header>
      <div class="ds-grid-2">
        <article class="ds-card">
          <div class="ds-card-header">
            <h3>Interviewer popover</h3>
            <span class="ds-status ds-status-ready">Listening</span>
          </div>
          <p><strong>You</strong> Would it be fair to assume custom aliases are lower volume?</p>
          <p><strong>AI</strong> Yes. Treat custom aliases as lower volume and validate uniqueness synchronously.</p>
          <label class="ds-field">
            <span class="ds-label">Ask a clarification</span>
            <textarea rows="3" placeholder="Type a follow-up question"></textarea>
          </label>
        </article>
        <article class="ds-card">
          <div class="ds-card-header">
            <h3>Transcript drawer</h3>
            <span class="ds-meta">Hidden by default</span>
          </div>
          {#each transcriptItems as item}
            <p>
              <span class="ds-meta">{item.at}</span>
              {item.text}
              {#if item.status}
                <span class="ds-status ds-status-ready">{item.status}</span>
              {/if}
            </p>
          {/each}
        </article>
        <article class="ds-card">
          <h3>Review summary</h3>
          <div class="ds-grid-2">
            <div class="ds-score">
              <span class="ds-label">Technical</span>
              <strong>82</strong>
              <p>Architecture score</p>
            </div>
            <div class="ds-score">
              <span class="ds-label">Communication</span>
              <strong>76</strong>
              <p>Speech coach score</p>
            </div>
          </div>
        </article>
        <article class="ds-card">
          <h3>Metric summary</h3>
          <div class="ds-card-meta">
            <span>1,248 words</span>
            <span>132 wpm</span>
            <span>12 fillers</span>
            <span>4 long pauses</span>
          </div>
        </article>
      </div>
    </section>
  </div>
</main>
