
    (function () {
      const state = {
        activeNav: 'chat',
        selectedProject: '',
        approval: 'Ask for approval',
        model: 'gemini',
        modelId: 'gemini-3.8-flash',
        customModelId: 'local-model',
        modelLabel: 'Gemini 3.8 Flash',
        effort: 'Google',
        planMode: false,
        micListening: false,
        skydiveActive: false,
        skydiveTier: 'Default',
        skydiveMic: true,
        attachments: [],
        recents: [],
        messages: [],
        settingsTab: 'general',
        settings: {
          colorMode: 'Dark',
          theme: 'Midnight',
          language: 'English',
          soundEffects: true,
          voiceReplies: true,
          autoUpdate: true,
          skydiveVision: true,
          customInstructions: 'Prefer clean modular code, concise explanations, and verify tests after edits.',
          memoryEnabled: true,
          setupScript: 'npm install && npm run build',
          autoCleanWorktrees: true,
          streamResponses: true,
          sandboxNetwork: false,
          shellConfirm: true,
          connectors: {
            codexSecurity: true,
            github: false,
            linear: false,
            drive: false,
            mcp: false
          }
        },
        scheduledTasks: [
          { title: 'Daily codebase summary', desc: 'Runs every day at 09:00 AM', active: true },
          { title: 'Dependency security audit', desc: 'Runs every Monday at 08:00 AM', active: false }
        ]
      };

      const modelCatalog = {
        gemini: { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash', provider: 'Google' },
        groq: { id: 'openai/gpt-oss-120b', label: 'GPT-OSS 120B', provider: 'Groq' },
        openrouter: { id: 'nvidia/nemotron-3-ultra-550b-a55b:free', label: 'Nemotron 3 Ultra', provider: 'OpenRouter' },
        cloudflare: { id: '@cf/zai-org/glm-4.7-flash', label: 'GLM 4.7 Flash', provider: 'Cloudflare' },
        huggingface: { id: 'meta-llama/Llama-3.3-70B-Instruct', label: 'Llama 3.3 70B', provider: 'Hugging Face' },
        coarena: { id: 'gemini-3-8-flash', label: 'Gemini 3.8 Flash', provider: 'CoArena' },
        custom: { id: 'local-model', label: 'Custom Model', provider: 'Custom API' }
      };
      const el = (id) => document.getElementById(id);
      const sidebar = el('sidebar');
      const mainArea = el('mainArea');
      const emptyHero = el('emptyHero');
      const chatThread = el('chatThread');
      const subviewPanel = el('subviewPanel');
      const composerDock = el('composerDock');
      const composerInput = el('composerInput');
      const composerChips = el('composerChips');
      const fileAttachInput = el('fileAttachInput');
      const sendIconWave = el('sendIconWave');
      const sendIconArrow = el('sendIconArrow');
      const sendBtn = el('sendBtn');
      // One primary composer control: microphone when empty, send when text exists.
      if (sendBtn && sendIconWave && sendIconArrow) {
        const composerActionStyles = document.createElement('style');
        composerActionStyles.id = 'replik-composer-single-action';
        composerActionStyles.textContent = `
          #sendBtn{position:relative;isolation:isolate;overflow:hidden;transition:background .22s ease,border-color .22s ease,box-shadow .22s ease,transform .22s cubic-bezier(.2,.8,.2,1)}
          #sendBtn svg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%) scale(.72) rotate(-18deg);opacity:0;transition:opacity .2s ease,transform .28s cubic-bezier(.2,.8,.2,1);pointer-events:none}
          #sendBtn svg.is-current{opacity:1;transform:translate(-50%,-50%) scale(1) rotate(0)}
          #sendBtn.voice-active{background:rgba(239,68,68,.16);border-color:rgba(248,113,113,.55);box-shadow:0 0 0 4px rgba(239,68,68,.08),0 0 22px rgba(239,68,68,.16)}
          #sendBtn.voice-active:after{content:"";position:absolute;inset:-3px;border:1px solid rgba(248,113,113,.55);border-radius:50%;animation:replikVoicePulse 1.8s ease-out infinite;pointer-events:none}
          #sendBtn:active{transform:scale(.94)}
          @keyframes replikVoicePulse{0%{transform:scale(.82);opacity:.7}100%{transform:scale(1.55);opacity:0}}
          @media(prefers-reduced-motion:reduce){#sendBtn,#sendBtn svg{transition:none!important}#sendBtn.voice-active:after{animation:none!important}}
        `;
        if (!document.getElementById(composerActionStyles.id)) document.head.appendChild(composerActionStyles);
        sendIconWave.innerHTML = '<path d="M12 2a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v1a7 7 0 0 1-14 0v-1M12 18v4m-4 0h8"/>';
        sendIconWave.setAttribute('viewBox','0 0 24 24');
        sendIconWave.setAttribute('fill','none');
        sendIconWave.setAttribute('stroke','currentColor');
        sendIconWave.setAttribute('stroke-width','1.9');
        sendIconWave.setAttribute('stroke-linecap','round');
        sendIconWave.setAttribute('stroke-linejoin','round');
        [sendIconWave,sendIconArrow].forEach(icon=>{icon.removeAttribute('hidden');icon.classList.add('composer-mode-icon');});
        sendIconWave.classList.add('is-current');
        el('micBtn')?.remove();
      }
      function syncComposerPrimaryAction() {
        if (!sendBtn || !sendIconWave || !sendIconArrow) return;
        sendIconWave.hidden = false;
        sendIconArrow.hidden = false;
        const hasText = Boolean(composerInput?.value.trim());
        const voiceActive = Boolean(orbitLiveCallActive);
        sendIconWave.classList.toggle('is-current', !hasText);
        sendIconArrow.classList.toggle('is-current', hasText);
        sendBtn.classList.toggle('voice-active', voiceActive);
        sendBtn.setAttribute('aria-label', hasText ? 'Send message' : (voiceActive ? 'End voice call' : 'Start voice call'));
        sendBtn.title = hasText ? 'Send message' : (voiceActive ? 'End Gemini Live call' : 'Start Gemini Live call');
      }
      const settingsModal = el('settingsModal');
      const settingsBody = el('settingsBody');
      const settingsModalTitle = el('settingsModalTitle');
      const searchModal = el('searchModal');
      const searchPaletteInput = el('searchPaletteInput');
      const searchResults = el('searchResults');
      const profileDropdown = el('profileDropdown');
      const composerCurtain = el('composerCurtain');
      const curtainTitle = el('curtainTitle');
      const curtainGrid = el('curtainGrid');
      const skydiveHud = el('skydiveHud');
      const skydiveBtn = el('skydiveBtn');
      const skydivePointer = el('skydivePointer');
      let curtainMode = null;

      let toastTimer = null;
      function showToast(msg) {
        const t = el('toast');
        t.textContent = msg;
        t.hidden = false;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => { t.hidden = true; }, 2400);
      }

      function closeCurtain() {
        if (!composerCurtain) return;
        curtainMode = null;
        composerCurtain.classList.remove('open');
        composerCurtain.setAttribute('aria-hidden', 'true');
        ['attachBtn', 'approvalBtn', 'chooseProjectBtn'].forEach((id) => {
          const b = el(id);
          if (b) b.setAttribute('aria-expanded', 'false');
        });
      }

      function openCurtain(mode) {
        if (curtainMode === mode && composerCurtain.classList.contains('open')) {
          closeCurtain();
          return;
        }
        closeAllDropdowns();
        curtainMode = mode;

        if (mode === 'attach') {
          curtainTitle.textContent = 'Add to prompt';
          curtainGrid.innerHTML = `
            <button class="curtain-item" type="button" data-curtain-act="files">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"></path><polyline points="17 8 12 3 7 8"></polyline><line x1="12" y1="3" x2="12" y2="15"></line></svg>
                <span>Upload file</span>
              </span>
              <span class="popover-item-sub">⌘U</span>
            </button>
            <button class="curtain-item" type="button" data-curtain-act="screen">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                <span>Share screen</span>
              </span>
              <span class="popover-item-sub">Live</span>
            </button>
            <button class="curtain-item" type="button" data-curtain-act="screenshot">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"></path><circle cx="12" cy="13" r="4"></circle></svg>
                <span>Capture screenshot</span>
              </span>
              <span class="popover-item-sub">⌘⇧S</span>
            </button>
            <button class="curtain-item" type="button" data-curtain-act="image">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"></rect><circle cx="8.5" cy="8.5" r="1.5"></circle><polyline points="21 15 16 10 5 21"></polyline></svg>
                <span>Attach image</span>
              </span>
              <span class="popover-item-sub">Photo</span>
            </button>
            <button class="curtain-item ${state.selectedProject ? 'active' : ''}" type="button" data-curtain-act="project">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                <span>${state.selectedProject ? 'Project: ' + state.selectedProject : 'Choose project'}</span>
              </span>
              <span class="popover-item-sub">Folder</span>
            </button>
            <button class="curtain-item ${state.planMode ? 'active' : ''}" type="button" data-curtain-act="plan">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="8" y1="6" x2="21" y2="6"></line><line x1="8" y1="12" x2="21" y2="12"></line><line x1="8" y1="18" x2="21" y2="18"></line><line x1="3" y1="6" x2="3.01" y2="6"></line><line x1="3" y1="12" x2="3.01" y2="12"></line><line x1="3" y1="18" x2="3.01" y2="18"></line></svg>
                <span>${state.planMode ? 'Plan mode on' : 'Plan mode'}</span>
              </span>
              <span class="popover-item-sub">⇧Tab</span>
            </button>
          `;
          el('attachBtn').setAttribute('aria-expanded', 'true');
        } else if (mode === 'approval') {
          curtainTitle.textContent = 'Approval policy';
          const policies = [
            { val: 'Ask for approval', sub: 'Default' },
            { val: 'Auto-approve edits', sub: 'Files only' },
            { val: 'Full Auto', sub: 'Sandboxed' }
          ];
          curtainGrid.innerHTML = policies.map((p) => `
            <button class="curtain-item ${state.approval === p.val ? 'active' : ''}" type="button" data-curtain-approval="${p.val}">
              <span>${p.val}</span>
              <span class="popover-item-sub">${p.sub}</span>
            </button>
          `).join('');
          el('approvalBtn').setAttribute('aria-expanded', 'true');
        } else if (mode === 'project') {
          curtainTitle.textContent = 'Choose project';
          const projects = [
            { val: '', label: 'No project', sub: 'Scratchpad' },
            { val: 'replic-ai-web', label: 'replic-ai-web', sub: 'Local' },
            { val: 'luno-assistant', label: 'luno-assistant', sub: 'GitHub' },
            { val: '__folder__', label: '+ Add local folder...', sub: 'Browse' }
          ];
          curtainGrid.innerHTML = projects.map((p) => `
            <button class="curtain-item ${p.val !== '__folder__' && state.selectedProject === p.val ? 'active' : ''}" type="button" data-curtain-project="${p.val}">
              <span class="curtain-item-left">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z"></path></svg>
                <span>${p.label}</span>
              </span>
              <span class="popover-item-sub">${p.sub}</span>
            </button>
          `).join('');
          el('chooseProjectBtn').setAttribute('aria-expanded', 'true');
        }

        curtainGrid.querySelectorAll('[data-curtain-act]').forEach((btn) => {
          btn.addEventListener('click', (e) => {
            e.stopPropagation();
            const act = btn.getAttribute('data-curtain-act');
            if (act === 'project') {
              openCurtain('project');
              return;
            }
            closeCurtain();
            if (act === 'files') fileAttachInput.click();
            else if (act === 'image') el('imageAttachInput').click();
            else if (act === 'screen') {
              const existing = state.attachments.find((a) => a.id === 'att-screen-live');
              if (!existing) {
                const screenFile = registerArtifactFile({
                  id: 'att-screen-live',
                  name: 'WorkspaceScreen.html',
                  icon: '🖥️',
                  kind: 'html',
                  badge: 'SCREEN',
                  meta: 'Live share • 1280×884',
                  content: '<div style="min-height:100vh;background:#0f1013;color:#f4f4f6;font-family:Inter,sans-serif;display:grid;place-items:center;padding:20px;"><div style="padding:24px 28px;border-radius:14px;background:#191a1f;border:1px solid rgba(255,255,255,0.1);text-align:center;"><div style="font-size:13px;color:#3b82f6;font-weight:600;margin-bottom:6px;">Live Screen Capture</div><div style="font-size:15px;font-weight:600;">REPLIK Workspace • 1280×884</div><div style="font-size:12px;color:#8e909e;margin-top:6px;">Ready for inspection</div></div></div>'
                });
                state.attachments.push(screenFile);
                renderChips();
              }
              showToast('Screen sharing attached');
            } else if (act === 'screenshot') {
              const existing = state.attachments.find((a) => a.id === 'att-screenshot-ws');
              if (!existing) {
                const shotFile = registerArtifactFile({
                  id: 'att-screenshot-ws',
                  name: 'Workspace-Screenshot.png',
                  icon: '📸',
                  kind: 'html',
                  badge: 'IMAGE',
                  meta: 'Captured • 1280×884',
                  content: '<div style="min-height:100vh;background:#0b0c10;color:#f4f4f6;font-family:Inter,sans-serif;padding:24px;"><div style="border-radius:14px;border:1px solid rgba(255,255,255,0.12);background:#151518;padding:20px;"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;"><span style="font-size:13px;font-weight:600;">Workspace Screenshot</span><span style="font-size:11px;color:#10b981;">1280×884</span></div><div style="height:140px;border-radius:10px;background:linear-gradient(135deg,#191a1f,#121826);border:1px solid rgba(255,255,255,0.08);display:grid;place-items:center;color:#a4a6b3;font-size:12px;">Captured REPLIK Viewport Preview</div></div></div>'
                });
                state.attachments.push(shotFile);
                renderChips();
              }
              showToast('Screenshot captured & attached');
            } else if (act === 'plan') {
              togglePlanMode();
            }
          });
        });

        curtainGrid.querySelectorAll('[data-curtain-approval]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.approval = btn.getAttribute('data-curtain-approval');
            el('approvalLabel').textContent = state.approval;
            closeCurtain();
          });
        });

        curtainGrid.querySelectorAll('[data-curtain-project]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const proj = btn.getAttribute('data-curtain-project');
            closeCurtain();
            if (proj === '__folder__') {
              showToast('Folder picker opened');
              return;
            }
            state.selectedProject = proj;
            el('projectBar').hidden = !proj;
            el('chooseProjectLabel').textContent = proj || 'Choose project';
            el('chooseProjectBtn').classList.toggle('selected', Boolean(proj));
            el('activeProjectPill').hidden = !proj;
            el('activeProjectPillName').textContent = proj;
            el('sidebarProjectsList').textContent = proj || 'No projects';
            if (proj) showToast('Project selected: ' + proj);
          });
        });

        composerCurtain.classList.add('open');
        composerCurtain.setAttribute('aria-hidden', 'false');
      }

      function closeAllDropdowns() {
        document.querySelectorAll('.popover-menu').forEach((m) => { m.hidden = true; });
        if (profileDropdown) {
          profileDropdown.classList.remove('open');
          profileDropdown.setAttribute('aria-hidden', 'true');
          const profBtn = el('openSettingsProfile');
          if (profBtn) profBtn.setAttribute('aria-expanded', 'false');
        }
        closeCurtain();
      }

      document.addEventListener('click', (e) => {
        if (!e.target.closest('.popover-menu') &&
            !e.target.closest('#profileDropdown') &&
            !e.target.closest('#openSettingsProfile') &&
            !e.target.closest('#composerCurtain') &&
            !e.target.closest('#brandMenuBtn') &&
            !e.target.closest('#notifBtn') &&
            !e.target.closest('#attachBtn') &&
            !e.target.closest('#chooseProjectBtn') &&
            !e.target.closest('#approvalBtn') &&
            !e.target.closest('#modelBtn')) {
          closeAllDropdowns();
        }
      });

      // Toggle Sidebar with smooth animation
      function toggleSidebar() {
        sidebar.classList.toggle('collapsed');
      }
      el('toggleSidebarBtn').addEventListener('click', toggleSidebar);

      // Dropdown toggles
      function toggleDropdown(btnId, menuId) {
        el(btnId).addEventListener('click', (e) => {
          e.stopPropagation();
          const menu = el(menuId);
          const wasHidden = menu.hidden;
          closeAllDropdowns();
          menu.hidden = !wasHidden;
        });
      }
      toggleDropdown('brandMenuBtn', 'brandDropdown');
      toggleDropdown('notifBtn', 'notifDropdown');
      toggleDropdown('modelBtn', 'modelDropdown');

      el('attachBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        openCurtain('attach');
      });
      el('approvalBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        openCurtain('approval');
      });
      el('chooseProjectBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        openCurtain('project');
      });
      el('curtainCloseBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        closeCurtain();
      });

      // Notifications mark read
      el('markNotifReadBtn').addEventListener('click', (e) => {
        e.stopPropagation();
        el('notifList').innerHTML = '<div class="empty-muted" style="padding:8px 9px;">All caught up</div>';
        showToast('Notifications marked as read');
      });

      // Artifact / File Registry & Right-Side Split Panel
      const fileRegistry = new Map();
      let fileSeq = 1;
      let activeArtifactId = null;
      let activeArtifactTab = 'preview';

      function formatFileSize(bytes) {
        if (!bytes && bytes !== 0) return 'File';
        if (bytes < 1024) return bytes + ' B';
        if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
      }

      function registerArtifactFile(fileObj) {
        const id = fileObj.id || ('file-' + (fileSeq++));
        const record = {
          id,
          name: fileObj.name || 'untitled.txt',
          icon: fileObj.icon || '📄',
          kind: fileObj.kind || 'code',
          badge: fileObj.badge || 'FILE',
          meta: fileObj.meta || 'Document',
          content: fileObj.content || '',
          dataUrl: fileObj.dataUrl || ''
        };
        fileRegistry.set(id, record);
        return record;
      }

      function attachLocalFile(file, isImage) {
        const ext = (file.name.split('.').pop() || '').toLowerCase();
        const isHtml = ext === 'html' || ext === 'htm';
        const isMd = ext === 'md' || ext === 'markdown';
        const isTextLike = isHtml || isMd || ['txt', 'js', 'ts', 'jsx', 'tsx', 'css', 'json', 'py', 'svg', 'csv', 'yml', 'yaml', 'xml', 'sh'].includes(ext);

        const rec = registerArtifactFile({
          name: file.name,
          icon: isImage ? '🖼️' : '📄',
          kind: isImage ? 'image' : (isHtml ? 'html' : (isMd ? 'markdown' : 'code')),
          badge: isImage ? 'IMAGE' : (ext ? ext.toUpperCase() : 'FILE'),
          meta: formatFileSize(file.size),
          content: isImage ? ('Image file: ' + file.name + ' (' + formatFileSize(file.size) + ')') : ('Loading ' + file.name + '...')
        });

        state.attachments.push(rec);
        renderChips();

        if (isImage) {
          const reader = new FileReader();
          reader.onload = () => {
            rec.dataUrl = String(reader.result || '');
            if (activeArtifactId === rec.id) renderArtifactBody();
          };
          reader.readAsDataURL(file);
        } else if (isTextLike) {
          const reader = new FileReader();
          reader.onload = () => {
            rec.content = String(reader.result || '');
            if (activeArtifactId === rec.id) renderArtifactBody();
          };
          reader.readAsText(file);
        } else {
          rec.content = 'Binary file: ' + file.name + '\nSize: ' + formatFileSize(file.size) + '\nType: ' + (file.type || 'application/octet-stream');
        }
      }

      // Composer + Menu & Attachment Chips
      function renderChips() {
        if (state.attachments.length === 0) {
          composerChips.hidden = true;
          composerChips.innerHTML = '';
          return;
        }
        composerChips.hidden = false;
        composerChips.innerHTML = state.attachments.map((item, idx) =>
          '<span class="attach-chip">' +
            '<span>' + item.icon + ' ' + item.name.replace(/</g, '&lt;') + '</span>' +
            '<button type="button" data-rm-chip="' + idx + '" aria-label="Remove attachment">×</button>' +
          '</span>'
        ).join('');
        composerChips.querySelectorAll('[data-rm-chip]').forEach((btn) => {
          btn.addEventListener('click', () => {
            state.attachments.splice(Number(btn.getAttribute('data-rm-chip')), 1);
            renderChips();
          });
        });
      }

      fileAttachInput.addEventListener('change', () => {
        Array.from(fileAttachInput.files || []).forEach((f) => {
          attachLocalFile(f, f.type && f.type.startsWith('image/'));
        });
        fileAttachInput.value = '';
      });

      el('imageAttachInput').addEventListener('change', () => {
        Array.from(el('imageAttachInput').files || []).forEach((f) => {
          attachLocalFile(f, true);
        });
        el('imageAttachInput').value = '';
      });

      document.querySelectorAll('[data-suggest]').forEach((btn) => {
        btn.addEventListener('click', () => {
          composerInput.value = btn.getAttribute('data-suggest');
          composerInput.dispatchEvent(new Event('input'));
          sendMessage();
        });
      });

      function togglePlanMode() {
        state.planMode = !state.planMode;
        el('planModePill').hidden = !state.planMode;
        showToast(state.planMode ? 'Plan mode enabled' : 'Plan mode disabled');
      }
      el('planModePill').addEventListener('click', togglePlanMode);

      document.querySelectorAll('[data-model]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const provider = btn.getAttribute('data-model');
          if (!modelCatalog[provider]) return;
          state.model = provider;
          state.modelId = provider === 'custom' ? state.customModelId : (btn.getAttribute('data-model-id') || modelCatalog[provider].id);
          state.modelLabel = btn.getAttribute('data-model-label') || modelCatalog[provider].label;
          state.effort = btn.getAttribute('data-effort') || btn.getAttribute('data-provider-label') || modelCatalog[provider].provider;
          el('modelName').textContent = state.modelLabel;
          el('modelEffort').textContent = state.effort;
          savePrefs();
          closeAllDropdowns();
        });
      });

      // Theme switcher (Dark/Light color mode + 4 accent palettes)
      const themes = {
        Midnight: { main: '#262624', sidebar: '#1f1f1d', surface: '#2c2c2a', composer: '#30302e', accent: '#d97757', glow: 'rgba(217, 119, 87, 0.09)', lightGlow: 'rgba(217, 119, 87, 0.06)' },
        Nordic:   { main: '#0e141b', sidebar: '#121a24', surface: '#17212d', composer: '#161f2b', accent: '#38bdf8', glow: 'rgba(56, 189, 248, 0.09)', lightGlow: 'rgba(14, 165, 233, 0.07)' },
        Emerald:  { main: '#0c1311', sidebar: '#111a17', surface: '#16221e', composer: '#15201c', accent: '#10b981', glow: 'rgba(16, 185, 129, 0.08)', lightGlow: 'rgba(16, 185, 129, 0.06)' },
        Amethyst: { main: '#110f17', sidebar: '#171420', surface: '#1d1928', composer: '#1b1825', accent: '#8b5cf6', glow: 'rgba(139, 92, 246, 0.09)', lightGlow: 'rgba(139, 92, 246, 0.07)' }
      };

      function applyTheme(name) {
        const t = themes[name] || themes.Midnight;
        state.settings.theme = name;
        const isLight = state.settings.colorMode === 'Light';
        const root = document.documentElement.style;
        root.setProperty('--bg-shell', isLight ? '#e3e7ee' : (name === 'Midnight' ? '#262624' : '#09090b'));
        root.setProperty('--bg-main', isLight ? '#f4f6f9' : t.main);
        root.setProperty('--bg-sidebar', isLight ? '#ebeff5' : t.sidebar);
        root.setProperty('--bg-surface', isLight ? '#fafbfd' : t.surface);
        root.setProperty('--bg-composer', isLight ? '#fafbfd' : t.composer);
        root.setProperty('--accent-blue', t.accent);
        root.setProperty('--accent-glow', isLight ? t.lightGlow : t.glow);
      }

      function applyColorMode(mode) {
        const normalized = mode === 'Light' ? 'Light' : 'Dark';
        state.settings.colorMode = normalized;
        document.documentElement.classList.toggle('light', normalized === 'Light');
        document.documentElement.classList.toggle('dark', normalized !== 'Light');
        applyTheme(state.settings.theme);
      }

      // Profile menu: use delegated, guarded handlers so the menu remains
      // operable in both the browser workspace and the packaged desktop WebView.
      const profileTrigger = el('openSettingsProfile');
      if (profileTrigger && profileDropdown) {
        const setProfileMenuOpen = (open) => {
          profileDropdown.classList.toggle('open', open);
          profileDropdown.setAttribute('aria-hidden', open ? 'false' : 'true');
          profileTrigger.setAttribute('aria-expanded', open ? 'true' : 'false');
          if (open) profileDropdown.style.pointerEvents = 'auto';
          else profileDropdown.style.pointerEvents = '';
        };

        profileTrigger.addEventListener('click', (e) => {
          e.preventDefault();
          e.stopImmediatePropagation();
          const shouldOpen = !profileDropdown.classList.contains('open');
          closeAllDropdowns();
          setProfileMenuOpen(shouldOpen);
        }, true);

        profileDropdown.addEventListener('click', (e) => {
          const btn = e.target.closest('[data-profile-act]');
          if (!btn) return;
          e.preventDefault();
          e.stopPropagation();
          const act = btn.getAttribute('data-profile-act');
          setProfileMenuOpen(false);
          if (act === 'plus') openSettingsTab('account');
          else if (act === 'personalization') openSettingsTab('personalization');
          else if (act === 'profile' || act === 'account') openSettingsTab('account');
          else if (act === 'settings') openSettingsTab('general');
          else if (act === 'help') showToast('Shortcuts: ⌘K Search • ⌘, Settings • ⌃Space ORBIT');
          else if (act === 'logout') { if (typeof Auth !== 'undefined' && typeof Auth.logout === 'function') Auth.logout(); else showToast('Sign-out is unavailable in this runtime.'); }
        });

        profileTrigger.addEventListener('keydown', (e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            profileTrigger.click();
          }
          if (e.key === 'Escape') setProfileMenuOpen(false);
        });

        document.addEventListener('keydown', (e) => {
          if (e.key === 'Escape' && profileDropdown.classList.contains('open')) {
            setProfileMenuOpen(false);
            profileTrigger.focus();
          }
        });
      }

      // REPLIK ORBIT uses the existing top-center HUD. No secondary panel is created.
      let orbitVoiceRecorder = null;
      let orbitVoiceStream = null;
      let orbitVoiceChunks = [];
      let orbitVoiceBusy = false;
      let orbitVoiceDiscard = false;
      let orbitWakeActive = false;
      let orbitWakeStream = null;
      let orbitWakeRecorder = null;
      let orbitWakeTimer = null;
      let orbitWakeArmedUntil = 0;
      let orbitWakeBusy = false;
      let orbitWakeGeneration = 0;
      let orbitMicPermissionGranted = false;
      let orbitLiveCallActive = false;
      let orbitLiveSocket = null;
      let orbitLiveSessionId = null;
      let orbitLiveUsesLocalApiKey = false;
      let orbitLiveSetupReady = false;
      let orbitLiveInputContext = null;
      let orbitLiveMicStream = null;
      let orbitLiveMicSource = null;
      let orbitLiveProcessor = null;
      let orbitLiveMicWorklet = null;
      let orbitLiveSilentGain = null;
      let orbitLivePendingAudioFrames = [];
      let orbitLiveAudioFlushTimer = null;
      let orbitLiveDroppedAudioFrames = 0;
      const ORBIT_LIVE_AUDIO_DIRECT_LIMIT = 48000;
      const ORBIT_LIVE_AUDIO_FLUSH_LIMIT = 24000;
      const ORBIT_LIVE_AUDIO_BACKLOG_LIMIT = 48000;
      const ORBIT_LIVE_AUDIO_QUEUE_FRAMES = 25;
      let orbitLiveOutputContext = null;
      let orbitLiveNextAudioTime = 0;
      let orbitLiveAudioSources = [];
      let orbitLiveScreenTimer = null;
      let orbitLiveHeartbeatTimer = null;
      let orbitLiveHeartbeatInFlight = false;
      let orbitLiveHeartbeatRequestId = 0;
      let orbitLiveHeartbeatFailures = 0;
      let orbitLiveConnectTimer = null;
      let orbitLiveUserTranscript = '';
      let orbitLiveModelTranscript = '';
      let orbitLiveSaving = false;
      let orbitLiveSuppressOutput = false;
      let orbitLiveGeneration = 0;
      let orbitLivePhase = 'idle';
      let orbitLivePhaseDetail = '';

      const ORBIT_LIVE_TRANSITIONS = {
        idle: ['requesting_permissions', 'failed'],
        requesting_permissions: ['connecting', 'stopping', 'failed'],
        connecting: ['starting_media', 'stopping', 'failed'],
        starting_media: ['ready', 'stopping', 'failed'],
        ready: ['stopping', 'failed'],
        stopping: ['idle'],
        failed: ['requesting_permissions', 'stopping', 'idle']
      };

      function setOrbitLivePhase(next, detail = '') {
        if (next !== orbitLivePhase && !ORBIT_LIVE_TRANSITIONS[orbitLivePhase]?.includes(next)) {
          console.warn('ORBIT invalid live phase transition:', orbitLivePhase, '->', next);
          return false;
        }
        orbitLivePhase = next;
        orbitLivePhaseDetail = String(detail || '');
        const isPersian = state.settings.language === 'Persian';
        const labels = {
          idle: isPersian ? 'تماس زنده خاموش است' : 'Live voice is off',
          requesting_permissions: isPersian ? 'در حال دریافت مجوز میکروفون…' : 'Requesting microphone permission…',
          connecting: isPersian ? 'در حال اتصال به Gemini Live…' : 'Connecting to Gemini Live…',
          starting_media: isPersian ? 'در حال آماده‌سازی صدا و تصویر…' : 'Preparing audio and screen…',
          ready: isPersian ? 'تماس زنده فعال است؛ صحبت کن.' : 'Live call connected · Speak now',
          stopping: isPersian ? 'در حال توقف تماس زنده…' : 'Stopping live call…',
          failed: isPersian ? 'اتصال ناموفق بود' : 'Live connection failed'
        };
        const button = el('orbitVoiceWakeBtn');
        const status = el('orbitVoiceStatus');
        if (button) {
          button.disabled = next === 'stopping';
          const buttonLabels = {
            idle: isPersian ? 'شروع گفتگوی زنده Gemini' : 'Start Gemini Live voice',
            requesting_permissions: isPersian ? 'در حال دریافت مجوز…' : 'Requesting permission…',
            connecting: isPersian ? 'در حال اتصال…' : 'Connecting…',
            starting_media: isPersian ? 'در حال آماده‌سازی…' : 'Preparing media…',
            ready: isPersian ? 'پایان تماس زنده Gemini' : 'End Gemini Live voice',
            stopping: isPersian ? 'در حال توقف…' : 'Stopping…',
            failed: isPersian ? 'تلاش دوباره برای اتصال' : 'Retry connection'
          };
          button.textContent = buttonLabels[next];
          button.setAttribute('aria-pressed', orbitLiveCallActive ? 'true' : 'false');
        }
        if (status) status.textContent = next === 'failed' && orbitLivePhaseDetail
          ? labels[next] + ': ' + orbitLivePhaseDetail
          : labels[next];
        const panelState = {
          idle: 'ready',
          requesting_permissions: 'connecting',
          connecting: 'connecting',
          starting_media: 'loading',
          ready: 'listening',
          stopping: 'processing',
          failed: 'error'
        }[next] || 'ready';
        if (typeof window !== 'undefined') window.REPLIK_ORBIT_LIVE_STATUS?.(labels[next], panelState);
        return true;
      }

      async function enableOrbitMicrophonePermission() {
        const api = window.REPLIK_ORBIT;
        if (!api) throw new Error('دسترسی میکروفون ORBIT فقط در نسخه دسکتاپ فعال است.');
        let status = await api.getStatus();
        if (!status.session_active) status = await api.startSession();
        if (!status.session_active) throw new Error('نشست ORBIT برای درخواست میکروفون فعال نشد.');
        await api.setPermission('microphone_control', true);
        orbitMicPermissionGranted = true;
      }

      async function disableOrbitMicrophonePermission() {
        if (!orbitMicPermissionGranted) return;
        orbitMicPermissionGranted = false;
        try { await window.REPLIK_ORBIT?.setPermission('microphone_control', false); } catch (_) {}
      }

      function speakOrbitReply(text) {
        if (orbitLiveCallActive || !orbitWakeActive || !state.settings.voiceReplies || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return false;
        const clean = String(text || '').replace(/<[^>]*>/g, ' ').replace(/[*_#>]/g, ' ').replace(/https?:\/\/\S+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 900);
        if (!clean) return false;
        try {
          window.speechSynthesis.cancel();
          const utterance = new SpeechSynthesisUtterance(clean);
          utterance.onerror = event => window.REPLIK_ORBIT_HUD?.('پخش پاسخ صوتی در دسترس نیست: ' + (event?.error || 'خطای گفتار'));
          const isFa = state.settings.language === 'Persian';
          utterance.lang = isFa ? 'fa-IR' : 'en-US';
          utterance.rate = 1;
          const voices = window.speechSynthesis.getVoices?.() || [];
          const preferred = voices.find(voice => voice.lang?.toLowerCase().startsWith(isFa ? 'fa' : 'en'));
          if (preferred) utterance.voice = preferred;
          window.speechSynthesis.speak(utterance);
          return true;
        } catch (error) {
          window.REPLIK_ORBIT_HUD?.('پخش پاسخ صوتی ناموفق بود: ' + (error?.message || error));
          return false;
        }
      }

      async function closeLiveSessionById(sessionId) {
        if (!sessionId || typeof API_BASE_URL === 'undefined' || typeof Auth === 'undefined' || !Auth.get()) return;
        try {
          await fetch(API_BASE_URL + '/ai/voice/session/close', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...Auth.headers() },
            body: JSON.stringify({ sessionId }),
            keepalive: true
          });
        } catch (_) {}
      }
      function orbitLiveAppendTranscript(current, chunk) {
        const nextText = String(chunk || '').trim();
        if (!nextText) return current;
        if (!current) return nextText;
        if (nextText === current || current.endsWith(nextText)) return current;
        if (nextText.startsWith(current)) return nextText;
        if (current.startsWith(nextText)) return current;
        return current + ' ' + nextText;
      }
      function orbitLiveExtractCommand(text) {
        const source = String(text || '').replace(/[ي]/g, 'ی').replace(/[ك]/g, 'ک').trim();
        const match = /اوربیت|اُربیت|orbit/i.exec(source);
        return match ? source.slice(match.index + match[0].length).replace(/^[\s،,:;.!؟-]+/, '').trim() : '';
      }
      function orbitLiveFloatToPcm16(input) {
        const output = new Int16Array(input.length);
        for (let i = 0; i < input.length; i += 1) {
          const sample = Math.max(-1, Math.min(1, input[i]));
          output[i] = sample < 0 ? sample * 32768 : sample * 32767;
        }
        return output;
      }
      function orbitLiveResample(input, sourceRate, targetRate) {
        if (sourceRate === targetRate) return input;
        const ratio = sourceRate / targetRate;
        const output = new Float32Array(Math.max(1, Math.round(input.length / ratio)));
        for (let i = 0; i < output.length; i += 1) {
          const position = i * ratio;
          const index = Math.floor(position);
          const fraction = position - index;
          const left = input[index] || 0;
          const right = input[index + 1] === undefined ? left : input[index + 1];
          output[i] = left + (right - left) * fraction;
        }
        return output;
      }
      function orbitLiveBytesToBase64(buffer) {
        const bytes = new Uint8Array(buffer);
        let binary = '';
        for (let i = 0; i < bytes.length; i += 0x8000) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        }
        return btoa(binary);
      }
      function orbitLiveBase64ToPcm16(encoded) {
        const binary = atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
        const aligned = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
        return new Int16Array(aligned);
      }
      function orbitLiveTransmitAudioFrame(socket, pcm) {
        try {
          socket.send(JSON.stringify({ realtimeInput: { audio: { data: orbitLiveBytesToBase64(pcm.buffer), mimeType: 'audio/pcm;rate=16000' } } }));
          return true;
        } catch (error) {
          console.warn('ORBIT Gemini Live audio send failed:', error);
          return false;
        }
      }
      function stopOrbitLiveAudioFlush() {
        if (orbitLiveAudioFlushTimer) clearInterval(orbitLiveAudioFlushTimer);
        orbitLiveAudioFlushTimer = null;
        orbitLivePendingAudioFrames = [];
      }
      function scheduleOrbitLiveAudioFlush() {
        if (orbitLiveAudioFlushTimer) return;
        orbitLiveAudioFlushTimer = setInterval(() => {
          const socket = orbitLiveSocket;
          if (!orbitLiveCallActive || !orbitLiveSetupReady || !socket || socket.readyState !== WebSocket.OPEN) {
            stopOrbitLiveAudioFlush();
            return;
          }
          // Wait for the browser's outbound queue to drain, then catch up using
          // a bounded half-second ring buffer instead of dropping every new frame.
          if (socket.bufferedAmount > ORBIT_LIVE_AUDIO_FLUSH_LIMIT) return;
          let sent = 0;
          while (orbitLivePendingAudioFrames.length &&
                 socket.bufferedAmount <= ORBIT_LIVE_AUDIO_BACKLOG_LIMIT &&
                 sent < ORBIT_LIVE_AUDIO_QUEUE_FRAMES) {
            const frame = orbitLivePendingAudioFrames.shift();
            if (!orbitLiveTransmitAudioFrame(socket, frame)) {
              orbitLivePendingAudioFrames.unshift(frame);
              break;
            }
            sent += 1;
          }
          if (!orbitLivePendingAudioFrames.length) {
            if (orbitLiveDroppedAudioFrames > 0) {
              window.REPLIK_ORBIT_HUD?.('شبکه کند بود؛ برای جلوگیری از تأخیر، ' + orbitLiveDroppedAudioFrames + ' فریم قدیمی صوت حذف شد.');
              orbitLiveDroppedAudioFrames = 0;
            }
            clearInterval(orbitLiveAudioFlushTimer);
            orbitLiveAudioFlushTimer = null;
          }
        }, 20);
      }
      function orbitLiveSendAudio(pcm) {
        const socket = orbitLiveSocket;
        if (!orbitLiveCallActive || !orbitLiveSetupReady || !socket || socket.readyState !== WebSocket.OPEN) return;
        if (socket.bufferedAmount <= ORBIT_LIVE_AUDIO_DIRECT_LIMIT && !orbitLivePendingAudioFrames.length) {
          orbitLiveTransmitAudioFrame(socket, pcm);
          return;
        }
        if (orbitLivePendingAudioFrames.length >= ORBIT_LIVE_AUDIO_QUEUE_FRAMES) {
          orbitLivePendingAudioFrames.shift();
          orbitLiveDroppedAudioFrames += 1;
        }
        orbitLivePendingAudioFrames.push(new Int16Array(pcm));
        scheduleOrbitLiveAudioFlush();
      }
      function orbitLiveClearPlayback() {
        orbitLiveAudioSources.forEach(source => { try { source.stop(); } catch (_) {} });
        orbitLiveAudioSources = [];
        orbitLiveNextAudioTime = orbitLiveOutputContext ? orbitLiveOutputContext.currentTime : 0;
      }
      function orbitLivePlayAudio(encoded, mimeType) {
        if (orbitLiveSuppressOutput || !orbitLiveCallActive || !orbitLiveOutputContext) return;
        try {
          const context = orbitLiveOutputContext;
          if (context.state !== 'running') void context.resume();
          const pcm = orbitLiveBase64ToPcm16(encoded);
          if (!pcm.length) return;
          const rateMatch = String(mimeType || '').match(/rate=(\d+)/i);
          const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
          const buffer = context.createBuffer(1, pcm.length, sampleRate);
          const channel = buffer.getChannelData(0);
          for (let i = 0; i < pcm.length; i += 1) channel[i] = pcm[i] / 32768;
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(context.destination);
          const now = context.currentTime;
          if (orbitLiveNextAudioTime < now - 0.08) orbitLiveNextAudioTime = now + 0.03;
          source.start(orbitLiveNextAudioTime);
          orbitLiveNextAudioTime += buffer.duration;
          orbitLiveAudioSources.push(source);
          source.onended = () => { orbitLiveAudioSources = orbitLiveAudioSources.filter(item => item !== source); };
        } catch (error) {
          console.error('ORBIT Gemini Live audio playback failed:', error);
          window.REPLIK_ORBIT_HUD?.('پخش صدای Gemini ناموفق بود: ' + (error?.message || error));
        }
      }
      function stopOrbitLiveMicrophone() {
        if (orbitLiveMicWorklet) {
          try { orbitLiveMicWorklet.port.onmessage = null; orbitLiveMicWorklet.port.postMessage({ type: 'stop' }); } catch (_) {}
          try { orbitLiveMicWorklet.disconnect(); } catch (_) {}
          orbitLiveMicWorklet = null;
        }
        if (orbitLiveProcessor) { try { orbitLiveProcessor.disconnect(); } catch (_) {} orbitLiveProcessor.onaudioprocess = null; orbitLiveProcessor = null; }
        if (orbitLiveMicSource) { try { orbitLiveMicSource.disconnect(); } catch (_) {} orbitLiveMicSource = null; }
        if (orbitLiveSilentGain) { try { orbitLiveSilentGain.disconnect(); } catch (_) {} orbitLiveSilentGain = null; }
        if (orbitLiveMicStream) { orbitLiveMicStream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} }); orbitLiveMicStream = null; }
        if (orbitLiveInputContext) { const context = orbitLiveInputContext; orbitLiveInputContext = null; context.close().catch(() => {}); }
      }
      async function startOrbitLiveMicrophone(generation = orbitLiveGeneration) {
        if (!navigator.mediaDevices?.getUserMedia) throw new Error('دسترسی به میکروفون در این محیط دسکتاپ در دسترس نیست.');
        const isCurrent = () => orbitLiveCallActive && generation === orbitLiveGeneration;
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true, latency: 0.02 },
          video: false
        });
        if (!isCurrent()) {
          stream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
          return;
        }
        orbitLiveMicStream = stream;
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        orbitLiveInputContext = new AudioContextClass({ latencyHint: 'interactive' });
        await orbitLiveInputContext.resume();
        if (!isCurrent()) { stopOrbitLiveMicrophone(); return; }
        if (orbitLiveInputContext.state !== 'running') throw new Error('میکروفون آماده نشد؛ مجوز ورودی صدا را بررسی کن.');
        orbitLiveMicSource = orbitLiveInputContext.createMediaStreamSource(orbitLiveMicStream);
        orbitLiveSilentGain = orbitLiveInputContext.createGain();
        orbitLiveSilentGain.gain.value = 0;

        let workletReady = false;
        if (orbitLiveInputContext.audioWorklet && typeof window.AudioWorkletNode === 'function') {
          let node = null;
          try {
            const workletUrl = new URL('/orbit-audio-worklet.js', window.location.href).toString();
            await orbitLiveInputContext.audioWorklet.addModule(workletUrl);
            if (!isCurrent()) { stopOrbitLiveMicrophone(); return; }
            node = new window.AudioWorkletNode(orbitLiveInputContext, 'replik-orbit-pcm16', {
              numberOfInputs: 1,
              numberOfOutputs: 1,
              outputChannelCount: [1],
              channelCount: 1,
              channelCountMode: 'explicit',
              channelInterpretation: 'speakers'
            });
            node.port.onmessage = event => {
              if (!isCurrent() || !orbitLiveSetupReady) return;
              if (!(event.data instanceof ArrayBuffer) || event.data.byteLength !== 640) return;
              orbitLiveSendAudio(new Int16Array(event.data));
            };
            node.onprocessorerror = () => {
              if (isCurrent()) {
                window.REPLIK_ORBIT_HUD?.('پردازش صدای ORBIT متوقف شد؛ تماس صوتی بسته می‌شود.');
                void stopOrbitLiveCall();
              }
            };
            orbitLiveMicSource.connect(node);
            node.connect(orbitLiveSilentGain);
            orbitLiveMicWorklet = node;
            workletReady = true;
          } catch (error) {
            if (node) {
              try { node.port.onmessage = null; node.port.postMessage({ type: 'stop' }); node.disconnect(); } catch (_) {}
            }
            try { orbitLiveMicSource.disconnect(); } catch (_) {}
            console.warn('ORBIT AudioWorklet unavailable; using compatibility audio capture:', error);
          }
        }

        // Compatibility path for older WebView2 builds. The modern path above
        // runs on the audio rendering thread and sends bounded 20 ms PCM frames.
        if (!workletReady) {
          if (typeof orbitLiveInputContext.createScriptProcessor !== 'function') {
            throw new Error('پردازشگر صوتی در این نسخه WebView2 در دسترس نیست؛ برنامه را به‌روزرسانی کن.');
          }
          orbitLiveProcessor = orbitLiveInputContext.createScriptProcessor(4096, 1, 1);
          orbitLiveProcessor.onaudioprocess = event => {
            if (!isCurrent() || !orbitLiveSetupReady) return;
            const sampled = orbitLiveResample(event.inputBuffer.getChannelData(0), orbitLiveInputContext.sampleRate, 16000);
            orbitLiveSendAudio(orbitLiveFloatToPcm16(sampled));
          };
          orbitLiveMicSource.connect(orbitLiveProcessor);
          orbitLiveProcessor.connect(orbitLiveSilentGain);
        }
        orbitLiveSilentGain.connect(orbitLiveInputContext.destination);
        orbitLiveMicStream.getAudioTracks().forEach(track => track.addEventListener('ended', () => {
          if (isCurrent()) {
            const reason = 'اتصال میکروفون قطع شد.';
            window.REPLIK_ORBIT_HUD?.(reason);
            void stopOrbitLiveCall().then(() => setOrbitLivePhase('failed', reason));
          }
        }, { once: true }));
      }
      function startOrbitLiveScreenFrames() {
        if (orbitLiveScreenTimer) clearInterval(orbitLiveScreenTimer);
        orbitLiveScreenTimer = setInterval(() => {
          const socket = orbitLiveSocket;
          const video = el('orbitScreenPreviewVideo');
          if (!orbitLiveCallActive || !orbitLiveSetupReady || !orbitScreenStream || !socket ||
              socket.readyState !== WebSocket.OPEN || socket.bufferedAmount > 160000 ||
              !video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return;
          try {
            // Gemini Live samples visual input at 1 FPS; 768px is the recommended frame edge.
            const scale = Math.min(1, 768 / Math.max(video.videoWidth, video.videoHeight));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
            canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
            const context = canvas.getContext('2d', { alpha: false });
            if (!context) return;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const data = canvas.toDataURL('image/jpeg', 0.5).split(',')[1];
            if (!data || data.length > 180000) return;
            socket.send(JSON.stringify({ realtimeInput: { video: { mimeType: 'image/jpeg', data } } }));
          } catch (error) { console.warn('ORBIT Gemini Live screen frame failed:', error); }
        }, 1000);
      }
      function stopOrbitLiveScreenFrames() {
        if (orbitLiveScreenTimer) clearInterval(orbitLiveScreenTimer);
        orbitLiveScreenTimer = null;
      }
      async function orbitLiveHeartbeat() {
        if (orbitLiveUsesLocalApiKey) return orbitLiveCallActive;
        const sessionId = orbitLiveSessionId;
        const generation = orbitLiveGeneration;
        if (!sessionId || !orbitLiveCallActive || orbitLiveHeartbeatInFlight) return false;
        const requestId = ++orbitLiveHeartbeatRequestId;
        orbitLiveHeartbeatInFlight = true;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 8000);
        const isCurrentRequest = () =>
          requestId === orbitLiveHeartbeatRequestId &&
          generation === orbitLiveGeneration &&
          sessionId === orbitLiveSessionId &&
          orbitLiveCallActive;
        try {
          const response = await fetch(API_BASE_URL + '/ai/voice/session/heartbeat', {
            method: 'POST', headers: { 'Content-Type': 'application/json', ...Auth.headers() },
            body: JSON.stringify({ sessionId }), signal: controller.signal, cache: 'no-store'
          });
          const data = await response.json().catch(() => ({}));
          if (!isCurrentRequest()) return false;
          if (response.status === 429 && data.code === 'LIVE_DAILY_QUOTA_EXCEEDED') throw new Error(data.message || 'سهمیه روزانه تماس زنده به پایان رسیده است.');
          if (!response.ok || !data.success) throw new Error(data.message || 'ثبت اتصال Gemini Live ناموفق بود.');
          orbitLiveHeartbeatFailures = 0;
          return true;
        } catch (error) {
          if (isCurrentRequest()) {
            orbitLiveHeartbeatFailures += 1;
            console.warn('ORBIT Gemini Live heartbeat failed:', error);
            if (orbitLiveHeartbeatFailures >= 2) {
              const reason = 'ارتباط با سرویس صوتی ناپایدار است؛ تماس متوقف می‌شود.';
              window.REPLIK_ORBIT_HUD?.(reason);
              void stopOrbitLiveCall().then(() => setOrbitLivePhase('failed', reason));
            }
          }
          return false;
        } finally {
          clearTimeout(timeout);
          if (requestId === orbitLiveHeartbeatRequestId) orbitLiveHeartbeatInFlight = false;
        }
      }
      async function saveOrbitLiveTurn(userText, modelText, sessionId) {
        if (!userText || !modelText || !sessionId || orbitLiveSaving) return;
        orbitLiveSaving = true;
        try {
          const response = await fetch(API_BASE_URL + '/ai/voice/turn', {
            method: 'POST', headers: { 'Content-Type': 'application/json', ...Auth.headers() },
            body: JSON.stringify({ conversationId: replikConversationId || undefined, sessionId, userText, modelText })
          });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data.success) throw new Error(data.message || 'ذخیره مکالمه صوتی انجام نشد.');
          replikConversationId = data.conversationId || replikConversationId;
          if (replikConversationId) persistLastConversation(replikConversationId);
        } catch (error) {
          console.warn('ORBIT Gemini Live turn save failed:', error);
          setOrbitInlineStatus('ذخیره مکالمه صوتی انجام نشد', 'error');
        } finally {
          orbitLiveSaving = false;
        }
        state.messages.push({ role: 'user', text: userText }, { role: 'assistant', text: modelText });
        mainArea.classList.remove('is-empty-chat');
        emptyHero.hidden = true;
        chatThread.hidden = false;
        renderReplikMessage('user', userText);
        renderReplikMessage('assistant', modelText);
        void loadReplikHistory();
      }
      async function submitOrbitVoiceCommand(rawCommand) {
        const command = String(rawCommand || '').trim().slice(0, 2500);
        if (!command) return;
        if (replikBusy) {
          window.REPLIK_ORBIT_HUD?.('یک پاسخ قبلی هنوز در حال تکمیل است؛ فرمان صوتی ارسال نشد. دوباره پس از پایان پاسخ بگو.');
          throw new Error('پاسخ قبلی هنوز کامل نشده است؛ فرمان صوتی را دوباره تکرار کن.');
        }
        await sendMessage({ silentVoice: true, prompt: command });
      }
      async function finishOrbitLiveTurn() {
        const userText = orbitLiveUserTranscript.trim();
        const modelText = orbitLiveModelTranscript.trim();
        orbitLiveUserTranscript = '';
        orbitLiveModelTranscript = '';
        if (!userText) { orbitLiveSuppressOutput = false; return; }
        const command = orbitLiveExtractCommand(userText);
        if (command) {
          orbitLiveSuppressOutput = false;
          window.REPLIK_ORBIT_HUD?.('فرمان صوتی دریافت شد؛ ORBIT در حال بررسی و اجرای آن است.');
          await submitOrbitVoiceCommand(command);
          return;
        }
        orbitLiveSuppressOutput = false;
        // Keep the live voice exchange audio-first: never mirror speech transcripts
        // into the visible chat thread. Gemini audio is already played live.
        window.REPLIK_ORBIT_HUD?.('گفتگوی صوتی آماده است؛ ادامه بده.');
      }
      async function stopOrbitLiveCall() {
        const sessionId = orbitLiveSessionId;
        const usedLocalApiKey = orbitLiveUsesLocalApiKey;
        const socket = orbitLiveSocket;
        const wasActive = orbitLiveCallActive || orbitLivePhase !== 'idle';
        orbitLiveCallActive = false;
        orbitWakeActive = false;
        orbitLiveSetupReady = false;
        if (wasActive) setOrbitLivePhase('stopping');
        orbitLiveGeneration += 1;
        stopOrbitLiveAudioFlush();
        orbitLiveDroppedAudioFrames = 0;
        orbitLiveHeartbeatRequestId += 1;
        orbitLiveHeartbeatInFlight = false;
        if (orbitLiveConnectTimer) clearTimeout(orbitLiveConnectTimer);
        orbitLiveConnectTimer = null;
        orbitLiveSessionId = null;
        orbitLiveSocket = null;
        if (orbitLiveHeartbeatTimer) clearInterval(orbitLiveHeartbeatTimer);
        orbitLiveHeartbeatTimer = null;
        stopOrbitLiveScreenFrames();
        if (socket && socket.readyState === WebSocket.OPEN) {
          try { socket.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); } catch (_) {}
          try { socket.close(1000, 'User ended ORBIT Gemini Live call'); } catch (_) {}
        } else if (socket && socket.readyState === WebSocket.CONNECTING) {
          try { socket.close(); } catch (_) {}
        }
        stopOrbitLiveMicrophone();
        orbitLiveClearPlayback();
        if (orbitLiveOutputContext) { orbitLiveOutputContext.close().catch(() => {}); orbitLiveOutputContext = null; }
        await disableOrbitMicrophonePermission();
        if (!usedLocalApiKey && sessionId && typeof API_BASE_URL !== 'undefined' && typeof Auth !== 'undefined' && Auth.get()) {
          try {
            await fetch(API_BASE_URL + '/ai/voice/session/close', {
              method: 'POST', headers: { 'Content-Type': 'application/json', ...Auth.headers() },
              body: JSON.stringify({ sessionId }), keepalive: true
            });
          } catch (_) {}
        }
        if (window.speechSynthesis) window.speechSynthesis.cancel();
        sendBtn?.classList.remove('mic-listening','voice-active');
        if (sendBtn) sendBtn.title = 'Start Gemini Live call';
        syncComposerPrimaryAction();
        state.micListening = false;
        orbitLiveUsesLocalApiKey = false;
        setOrbitLivePhase('idle');
        window.REPLIK_ORBIT_HUD?.('تماس زنده Gemini متوقف شد.');
      }
      function shutdownOrbitPageResources() {
        const sessionId = orbitLiveSessionId;
        const liveSocket = orbitLiveSocket;

        orbitLiveCallActive = false;
        orbitWakeActive = false;
        orbitLiveSetupReady = false;
        orbitLiveGeneration += 1;
        orbitWakeGeneration += 1;
        orbitLiveHeartbeatRequestId += 1;
        orbitLiveHeartbeatInFlight = false;
        orbitLiveSessionId = null;
        orbitLiveSocket = null;

        if (orbitLiveConnectTimer) clearTimeout(orbitLiveConnectTimer);
        orbitLiveConnectTimer = null;
        if (orbitLiveHeartbeatTimer) clearInterval(orbitLiveHeartbeatTimer);
        orbitLiveHeartbeatTimer = null;
        stopOrbitLiveAudioFlush();
        stopOrbitLiveScreenFrames();

        if (liveSocket && (liveSocket.readyState === WebSocket.OPEN || liveSocket.readyState === WebSocket.CONNECTING)) {
          if (liveSocket.readyState === WebSocket.OPEN) {
            try { liveSocket.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } })); } catch (_) {}
          }
          try { liveSocket.close(1000, 'REPLIK application is closing'); } catch (_) {}
        }

        stopOrbitLiveMicrophone();
        for (const stream of [orbitVoiceStream, orbitWakeStream, orbitScreenStream]) {
          if (stream) stream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
        }
        orbitVoiceStream = null;
        orbitWakeStream = null;
        orbitScreenStream = null;
        orbitScreenCaptureSurface = null;
        orbitMicPermissionGranted = false;
        orbitVoiceDiscard = true;

        for (const recorder of [orbitVoiceRecorder, orbitWakeRecorder]) {
          if (recorder && recorder.state !== 'inactive') {
            try { recorder.stop(); } catch (_) {}
          }
        }
        orbitVoiceRecorder = null;
        orbitWakeRecorder = null;
        orbitVoiceChunks = [];
        if (orbitWakeTimer) clearInterval(orbitWakeTimer);
        orbitWakeTimer = null;

        const previewVideo = el('orbitScreenPreviewVideo');
        if (previewVideo) {
          try { previewVideo.pause(); } catch (_) {}
          previewVideo.srcObject = null;
          previewVideo.hidden = true;
        }

        orbitLiveClearPlayback();
        if (orbitLiveOutputContext) {
          const outputContext = orbitLiveOutputContext;
          orbitLiveOutputContext = null;
          try { void outputContext.close().catch(() => {}); } catch (_) {}
        }
        if (window.speechSynthesis) {
          try { window.speechSynthesis.cancel(); } catch (_) {}
        }

        if (sessionId && typeof API_BASE_URL !== 'undefined' && typeof Auth !== 'undefined' && Auth.get()) {
          try {
            const closeHeaders = { 'Content-Type': 'application/json', ...Auth.headers() };
            void fetch(API_BASE_URL + '/ai/voice/session/close', {
              method: 'POST',
              headers: closeHeaders,
              body: JSON.stringify({ sessionId }),
              keepalive: true
            }).catch(() => {});
          } catch (_) {}
        }

        // Do not await this during pagehide. Rust owns the final guaranteed cleanup.
        try {
          const stopPromise = window.REPLIK_ORBIT?.stopAll();
          if (stopPromise && typeof stopPromise.catch === 'function') void stopPromise.catch(() => {});
        } catch (_) {}
      }

      window.addEventListener('pagehide', shutdownOrbitPageResources, { once: true });


      let orbitGeminiSetupPromise = null;
      function showOrbitGeminiSetupDialog() {
        if (orbitGeminiSetupPromise) {
          document.getElementById('orbitGeminiApiKeyInput')?.focus();
          return orbitGeminiSetupPromise;
        }
        orbitGeminiSetupPromise = new Promise((resolve) => {
          document.getElementById('orbitGeminiSetupOverlay')?.remove();
          const isFa = state.settings.language === 'Persian';
          const overlay = document.createElement('div');
          overlay.id = 'orbitGeminiSetupOverlay';
          overlay.innerHTML = `
            <section class="orbit-key-dialog" role="dialog" aria-modal="true" aria-labelledby="orbitGeminiSetupTitle">
              <div class="orbit-key-mark" aria-hidden="true">O</div>
              <div class="orbit-key-eyebrow">${isFa ? 'راه‌اندازی اولیه ORBIT' : 'ORBIT · FIRST-TIME SETUP'}</div>
              <h2 id="orbitGeminiSetupTitle">${isFa ? 'اتصال به Gemini' : 'Connect Gemini'}</h2>
              <p>${isFa ? 'کلید شخصی Gemini را یک‌بار وارد کن. کلید فقط در Windows Credential Manager ذخیره می‌شود و برای هر اتصال، توکن موقت ساخته خواهد شد.' : 'Add your Gemini API key once. It is stored in Windows Credential Manager; ORBIT creates a short-lived token whenever it connects.'}</p>
              <label for="orbitGeminiApiKeyInput">${isFa ? 'Gemini API Key' : 'Gemini API key'}</label>
              <div class="orbit-key-input-wrap">
                <input id="orbitGeminiApiKeyInput" type="password" autocomplete="off" spellcheck="false" placeholder="AIza…" />
                <button id="orbitGeminiRevealKey" type="button">${isFa ? 'نمایش' : 'Show'}</button>
              </div>
              <div id="orbitGeminiSetupError" role="alert" aria-live="polite"></div>
              <div class="orbit-key-actions">
                <button id="orbitGeminiSetupCancel" type="button">${isFa ? 'انصراف' : 'Cancel'}</button>
                <button id="orbitGeminiSetupSave" type="button">${isFa ? 'ذخیره و فعال‌سازی' : 'Save & continue'}</button>
              </div>
              <div class="orbit-key-footnote">${isFa ? 'کلید به سرور REPLIK ارسال نمی‌شود و در localStorage هم نگهداری نمی‌شود.' : 'Your key is not sent to REPLIK servers or stored in localStorage.'}</div>
            </section>`;
          const style = document.createElement('style');
          style.id = 'orbitGeminiSetupStyles';
          style.textContent = `
            #orbitGeminiSetupOverlay{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:24px;background:rgba(5,7,12,.74);backdrop-filter:blur(12px)}
            .orbit-key-dialog{width:min(460px,100%);padding:30px;border:1px solid rgba(255,255,255,.13);border-radius:22px;background:linear-gradient(155deg,#20232d,#141720);color:#f7f8fc;box-shadow:0 28px 90px rgba(0,0,0,.48);font-family:inherit}
            .orbit-key-mark{width:42px;height:42px;display:grid;place-items:center;border-radius:14px;background:linear-gradient(135deg,#8b5cf6,#4263eb);font-size:21px;font-weight:800;margin-bottom:18px}
            .orbit-key-eyebrow{font-size:10px;letter-spacing:.16em;color:#a5b4fc;font-weight:700}
            .orbit-key-dialog h2{margin:8px 0 8px;font-size:25px;font-weight:700}
            .orbit-key-dialog p{margin:0 0 22px;color:#aeb5c4;font-size:13px;line-height:1.9}
            .orbit-key-dialog label{display:block;margin-bottom:8px;font-size:12px;color:#dbe1ee}
            .orbit-key-input-wrap{display:flex;gap:8px;padding:7px;border:1px solid #42495b;border-radius:12px;background:#11151e}
            .orbit-key-input-wrap:focus-within{border-color:#8b9df8;box-shadow:0 0 0 3px rgba(99,102,241,.14)}
            #orbitGeminiApiKeyInput{min-width:0;flex:1;border:0;outline:0;background:transparent;color:#fff;font:inherit;font-size:13px;padding:7px}
            #orbitGeminiRevealKey{border:0;border-radius:8px;background:#292f40;color:#dce2f5;padding:0 12px;cursor:pointer}
            #orbitGeminiSetupError{min-height:22px;margin-top:8px;color:#fca5a5;font-size:12px}
            .orbit-key-actions{display:flex;justify-content:flex-end;gap:10px;margin-top:8px}
            .orbit-key-actions button{border:1px solid #434b60;border-radius:10px;padding:10px 15px;background:#262c3a;color:#e5e7eb;cursor:pointer}
            #orbitGeminiSetupSave{border-color:#6476ed;background:#5267df;color:white;font-weight:700}
            .orbit-key-actions button:disabled{opacity:.55;cursor:wait}
            .orbit-key-footnote{margin-top:18px;color:#858fa2;font-size:10px;line-height:1.8}
            @media(prefers-reduced-motion:no-preference){.orbit-key-dialog{animation:orbitKeyEnter .22s ease-out}@keyframes orbitKeyEnter{from{opacity:0;transform:translateY(10px) scale(.985)}to{opacity:1;transform:translateY(0) scale(1)}}}
          `;
          if (!document.getElementById(style.id)) document.head.appendChild(style);
          document.body.appendChild(overlay);
          const input = overlay.querySelector('#orbitGeminiApiKeyInput');
          const saveButton = overlay.querySelector('#orbitGeminiSetupSave');
          const errorNode = overlay.querySelector('#orbitGeminiSetupError');
          let completed = false;
          const finish = (value) => {
            if (completed) return;
            completed = true;
            input.value = '';
            overlay.remove();
            orbitGeminiSetupPromise = null;
            resolve(value);
          };
          overlay.querySelector('#orbitGeminiSetupCancel').addEventListener('click', () => finish(false));
          overlay.querySelector('#orbitGeminiRevealKey').addEventListener('click', (event) => {
            input.type = input.type === 'password' ? 'text' : 'password';
            event.currentTarget.textContent = input.type === 'password' ? (isFa ? 'نمایش' : 'Show') : (isFa ? 'پنهان' : 'Hide');
            input.focus();
          });
          saveButton.addEventListener('click', async () => {
            const key = input.value.trim();
            if (key.length < 20 || key.length > 256 || /\s/.test(key)) {
              errorNode.textContent = isFa ? 'کلید واردشده معتبر نیست.' : 'Enter a valid Gemini API key.';
              input.focus();
              return;
            }
            saveButton.disabled = true;
            saveButton.textContent = isFa ? 'در حال ذخیره…' : 'Saving…';
            try {
              await window.REPLIK_ORBIT.saveGeminiApiKey(key);
              input.value = '';
              finish(true);
              showToast(isFa ? 'کلید Gemini در حافظه امن ویندوز ذخیره شد.' : 'Gemini key saved securely in Windows.');
            } catch (error) {
              errorNode.textContent = error?.message || (isFa ? 'ذخیره کلید ناموفق بود.' : 'Could not save the key.');
              saveButton.disabled = false;
              saveButton.textContent = isFa ? 'ذخیره و فعال‌سازی' : 'Save & continue';
            }
          });
          input.addEventListener('keydown', (event) => { if (event.key === 'Enter') saveButton.click(); });
          overlay.addEventListener('click', (event) => { if (event.target === overlay) finish(false); });
          input.focus();
        });
        return orbitGeminiSetupPromise;
      }

      async function ensureOrbitGeminiKey() {
        const api = window.REPLIK_ORBIT;
        if (!api?.hasGeminiApiKey) throw new Error('قابلیت کلید شخصی ORBIT فقط در نسخه دسکتاپ در دسترس است.');
        if (await api.hasGeminiApiKey()) return true;
        return showOrbitGeminiSetupDialog(true);
      }

      async function startOrbitWakeListening() {
        if (orbitLiveCallActive) return;
        if (orbitLivePhase === 'stopping') {
          throw new Error('تماس قبلی هنوز در حال آزادسازی منابع است؛ پس از پایان توقف دوباره تلاش کن.');
        }
        if (!window.REPLIK_ORBIT?.createGeminiLiveToken) {
          throw new Error('پل امن Gemini در نسخه دسکتاپ در دسترس نیست.');
        }
        if (!window.WebSocket || !navigator.mediaDevices?.getUserMedia) throw new Error('تماس صوتی زنده در این نسخه دسکتاپ پشتیبانی نمی‌شود.');
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        if (!AudioContextClass) throw new Error('خروجی صوتی در این محیط پشتیبانی نمی‌شود.');
        orbitLiveCallActive = true;
        orbitWakeActive = true;
        setOrbitLivePhase('requesting_permissions');
        orbitLiveSetupReady = false;
        orbitLiveUserTranscript = '';
        orbitLiveModelTranscript = '';
        orbitLiveSuppressOutput = false;
        orbitLiveHeartbeatFailures = 0;
        stopOrbitLiveAudioFlush();
        orbitLiveDroppedAudioFrames = 0;
        orbitLiveGeneration += 1;
        const generation = orbitLiveGeneration;
        const voiceButton = document.getElementById('orbitVoiceWakeBtn');
        const voiceStatus = document.getElementById('orbitVoiceStatus');
        if (voiceButton) voiceButton.textContent = state.settings.language === 'Persian' ? 'در حال اتصال…' : 'Connecting…';
        sendBtn?.classList.add('mic-listening','voice-active');
        if (sendBtn) sendBtn.title = 'Gemini Live call · Connecting';
        syncComposerPrimaryAction();
        if (voiceStatus) voiceStatus.textContent = state.settings.language === 'Persian' ? 'در حال اتصال به Gemini Live' : 'Connecting to Gemini Live';
        try {
          // Resume output directly from the user's click before network work starts.
          orbitLiveOutputContext = new AudioContextClass({ sampleRate: 24000 });
          await orbitLiveOutputContext.resume();
          if (orbitLiveOutputContext.state !== 'running') throw new Error('خروجی صوتی آماده نشد؛ یک‌بار دیگر تماس را شروع کن.');
          await enableOrbitMicrophonePermission();
          if (!orbitLiveCallActive || generation !== orbitLiveGeneration) return;
          setOrbitLivePhase('connecting');
          if (!await ensureOrbitGeminiKey()) throw new Error('راه‌اندازی Gemini لغو شد.');
          const tokenData = await window.REPLIK_ORBIT.createGeminiLiveToken();
          if (!tokenData?.token || !tokenData?.model) throw new Error('توکن موقت Gemini Live دریافت نشد.');
          orbitLiveUsesLocalApiKey = true;
          if (!orbitLiveCallActive || generation !== orbitLiveGeneration) return;
          orbitLiveSessionId = null;
          const socketUrl = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=' + encodeURIComponent(tokenData.token);
          const socket = new WebSocket(socketUrl);
          orbitLiveSocket = socket;
          const connectTimer = setTimeout(() => {
            if (orbitLiveCallActive && orbitLiveSocket === socket && !orbitLiveSetupReady) {
              orbitLiveConnectTimer = null;
              const reason = 'Gemini Live پاسخ نداد؛ اتصال به‌موقع برقرار نشد.';
              window.REPLIK_ORBIT_HUD?.(reason);
              void stopOrbitLiveCall().then(() => setOrbitLivePhase('failed', reason));
            }
          }, 20000);
          orbitLiveConnectTimer = connectTimer;
          socket.onopen = () => {
            if (!orbitLiveCallActive || orbitLiveSocket !== socket) return;
            socket.send(JSON.stringify({
              setup: {
                model: 'models/' + tokenData.model,
                generationConfig: {
                  responseModalities: ['AUDIO'],
                  speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Algieba' } } }
                },
                historyConfig: { initialHistoryInClientContent: true },
                inputAudioTranscription: {},
                outputAudioTranscription: {}
              }
            }));
          };
          socket.onmessage = async event => {
            if (!orbitLiveCallActive || orbitLiveSocket !== socket) return;
            try {
              const raw = typeof event.data === 'string' ? event.data :
                typeof event.data?.text === 'function' ? await event.data.text() : new TextDecoder().decode(event.data);
              const packet = JSON.parse(raw);
              if (packet.error) throw new Error(packet.error.message || 'Gemini Live خطا برگرداند.');
              if (packet.goAway) window.REPLIK_ORBIT_HUD?.('اتصال Gemini Live به‌زودی نوسازی می‌شود؛ در صورت قطع، تماس را دوباره شروع کن.');
              if (packet.setupComplete) {
                clearTimeout(connectTimer);
                if (orbitLiveConnectTimer === connectTimer) orbitLiveConnectTimer = null;
                setOrbitLivePhase('starting_media');
                orbitLiveSetupReady = true;
                const prior = (state.messages || []).slice(-16).filter(item => item && item.text && ['user', 'assistant'].includes(item.role));
                if (prior.length) {
                  socket.send(JSON.stringify({
                    clientContent: {
                      turns: prior.map(item => ({ role: item.role === 'assistant' ? 'model' : 'user', parts: [{ text: item.text }] })),
                      turnComplete: false
                    }
                  }));
                }
                await startOrbitLiveMicrophone(generation);
                if (!orbitLiveCallActive || orbitLiveSocket !== socket) return;
                // Local-key sessions do not depend on REPLIK voice-token or heartbeat APIs.
                saveOrbitPermissionPrefs({ microphone_control: true });
                if (!orbitLiveUsesLocalApiKey) {
                  if (!await orbitLiveHeartbeat()) {
                    if (!orbitLiveCallActive || generation !== orbitLiveGeneration || orbitLiveSocket !== socket) return;
                    throw new Error('ثبت اتصال تماس زنده ناموفق بود؛ دوباره تلاش کن.');
                  }
                  if (orbitLiveHeartbeatTimer) clearInterval(orbitLiveHeartbeatTimer);
                  orbitLiveHeartbeatTimer = setInterval(() => { void orbitLiveHeartbeat(); }, 20000);
                }
                startOrbitLiveScreenFrames();
                setOrbitLivePhase('ready');
                if (voiceButton) voiceButton.textContent = state.settings.language === 'Persian' ? 'پایان تماس زنده Gemini' : 'End Gemini Live voice';
                if (voiceStatus) voiceStatus.textContent = state.settings.language === 'Persian' ? 'تماس زنده فعال است؛ صحبت کن.' : 'Live call connected';
                window.REPLIK_ORBIT_HUD?.(orbitScreenStream ? 'تماس زنده Gemini متصل شد؛ صحبت کن. اشتراک صفحه هم فعّال است.' : 'تماس زنده Gemini متصل شد؛ صحبت کن.');
                return;
              }
              const content = packet.serverContent;
              if (!content) return;
              if (content.interrupted) orbitLiveClearPlayback();
              if (content.inputTranscription?.text) {
                orbitLiveUserTranscript = orbitLiveAppendTranscript(orbitLiveUserTranscript, content.inputTranscription.text);
                if (orbitLiveExtractCommand(orbitLiveUserTranscript)) {
                  orbitLiveSuppressOutput = true;
                  orbitLiveClearPlayback();
                }
                window.REPLIK_ORBIT_HUD?.('صدایت دریافت شد؛ در حال پردازش…');
              }
              if (content.outputTranscription?.text) {
                orbitLiveModelTranscript = orbitLiveAppendTranscript(orbitLiveModelTranscript, content.outputTranscription.text);
              }
              const parts = content.modelTurn && content.modelTurn.parts;
              if (Array.isArray(parts)) {
                for (const part of parts) {
                  if (part.inlineData?.data && !orbitLiveSuppressOutput) orbitLivePlayAudio(part.inlineData.data, part.inlineData.mimeType);
                }
              }
              if (content.turnComplete) {
                await finishOrbitLiveTurn();
                if (orbitLiveCallActive && voiceStatus) voiceStatus.textContent = state.settings.language === 'Persian' ? 'تماس زنده فعال است؛ ادامه بده.' : 'Live call connected';
                if (orbitLiveCallActive) window.REPLIK_ORBIT_HUD?.('Gemini Live آماده دریافت فرمان بعدی است.');
              }
            } catch (error) {
              console.error('ORBIT Gemini Live message failed:', error);
              window.REPLIK_ORBIT_HUD?.('خطای تماس زنده: ' + (error?.message || error));
              void stopOrbitLiveCall().then(() => setOrbitLivePhase('failed', error?.message || String(error)));
            }
          };
          socket.onerror = () => {
            if (orbitLiveCallActive && orbitLiveSocket === socket) window.REPLIK_ORBIT_HUD?.('ارتباط WebSocket با Gemini Live برقرار نشد.');
          };
          socket.onclose = () => {
            clearTimeout(connectTimer);
            if (orbitLiveConnectTimer === connectTimer) orbitLiveConnectTimer = null;
            if (orbitLiveSocket === socket) orbitLiveSocket = null;
            if (orbitLiveCallActive && generation === orbitLiveGeneration) {
              const reason = 'تماس Gemini Live قطع شد. برای اتصال دوباره تماس را شروع کن.';
              window.REPLIK_ORBIT_HUD?.(reason);
              void stopOrbitLiveCall().then(() => setOrbitLivePhase('failed', reason));
            }
          };
        } catch (error) {
          console.error('ORBIT Gemini Live startup failed:', error);
          await stopOrbitLiveCall();
          setOrbitLivePhase('failed', error?.message || String(error));
          throw error;
        }
      }
      function stopOrbitWakeListening() {
        void stopOrbitLiveCall();
      }
      window.REPLIK_ORBIT_LIVE_START = startOrbitWakeListening;
      window.REPLIK_ORBIT_LIVE_STOP = stopOrbitLiveCall;
      const ORBIT_PERMISSION_PREFS_KEY = 'replik-orbit-permission-consents-v1';
      const ORBIT_PERMISSION_DEFINITIONS = [
        { key: 'microphone_control', title: 'میکروفون و گفتگوی زنده Gemini', detail: 'صدای تو به Gemini Live ارسال می‌شود تا مکالمه صوتی زنده برقرار شود.' },
        { key: 'screen_preview', title: 'اشتراک‌گذاری نمایشگر', detail: 'نمایشگر کاملی که از پنجره انتخاب می‌کنی به ORBIT نشان داده می‌شود.' },
        { key: 'pointer_control', title: 'کنترل نشانگر موس', detail: 'ORBIT می‌تواند نشانگر را جابه‌جا کند؛ حرکت فیزیکی موس تو فوراً کنترل را پس می‌گیرد.' },
        { key: 'app_control', title: 'اجرای برنامه‌های مجاز', detail: 'ORBIT می‌تواند برنامه‌های از پیش مجاز ویندوز و نشانی‌های وب را باز کند.' },
        { key: 'browser_control', title: 'کنترل Chrome اختصاصی ORBIT', detail: 'ORBIT می‌تواند تب‌ها را بررسی و در کادرها متن وارد کند؛ کلیک‌های حساس همچنان نیاز به تأیید دارند.' }
      ];

      function readOrbitPermissionPrefs() {
        try {
          const raw = localStorage.getItem(ORBIT_PERMISSION_PREFS_KEY);
          if (!raw) return null;
          const parsed = JSON.parse(raw);
          if (!parsed || parsed.version !== 1 || typeof parsed.permissions !== 'object') return null;
          return parsed.permissions;
        } catch (_) { return null; }
      }

      function saveOrbitPermissionPrefs(permissions) {
        try {
          const previous = readOrbitPermissionPrefs() || {};
          const next = { ...previous, ...permissions };
          localStorage.setItem(ORBIT_PERMISSION_PREFS_KEY, JSON.stringify({
            version: 1,
            savedAt: new Date().toISOString(),
            permissions: next
          }));
          return next;
        } catch (error) {
          console.warn('ORBIT permission preferences could not be saved:', error);
          return null;
        }
      }

      // The old first-run permission modal was removed. Starting ORBIT
      // no longer opens a second full-screen panel. Capabilities remain
      // disabled until the user enables them individually in REPLIK Settings.
      function requestOrbitPermissionSelection() {
        return Promise.resolve({
          permissions: {
            microphone_control: false,
            screen_preview: false,
            pointer_control: false,
            app_control: false,
            browser_control: false
          },
          screenPickerPromise: null
        });
      }

      async function applyOrbitPermission(api, capability, enabled) {
        const current = await api.getStatus();
        if (!!current[capability] !== !!enabled) await api.setPermission(capability, !!enabled);
      }

      async function attachOrbitScreenStream(stream) {
        orbitScreenStream = stream;
        const track = stream.getVideoTracks()[0];
        orbitScreenCaptureSurface = track?.getSettings?.().displaySurface || null;
        const video = el('orbitScreenPreviewVideo');
        if (video) {
          video.srcObject = stream;
          video.hidden = false;
          await video.play().catch(() => {});
        }
        const status = el('orbitScreenPreviewStatus');
        if (status) status.textContent = 'Screen preview active · live frames sent during Gemini Live';
        const button = el('orbitScreenPreviewBtn');
        if (button) button.textContent = 'Stop screen preview';
        if (track) track.addEventListener('ended', stopOrbitScreenPreview, { once: true });
        if (orbitLiveCallActive && orbitLiveSetupReady) startOrbitLiveScreenFrames();
      }

      function setOrbitInlineStatus(message, state = 'error') {
        const status = el('skydiveStatusText');
        const hud = el('skydiveHud');
        if (status) { status.textContent = message; status.title = message; }
        if (hud) hud.hidden = false;
        window.REPLIK_ORBIT_LIVE_STATUS?.(message, state);
      }

      async function toggleORBIT(force) {
        const shouldEnable = typeof force === 'boolean' ? force : !state.skydiveActive;
        if (!shouldEnable) {
          try {
            await stopOrbitLiveCall();
            if (orbitVoiceRecorder && orbitVoiceRecorder.state !== 'inactive') {
              orbitVoiceDiscard = true;
              try { orbitVoiceRecorder.stop(); } catch (_) {}
            } else {
              if (orbitVoiceStream) orbitVoiceStream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
              orbitVoiceStream = null;
              orbitVoiceRecorder = null;
              orbitVoiceChunks = [];
            }
            stopOrbitScreenPreview();
            if (window.REPLIK_ORBIT) await window.REPLIK_ORBIT.stopAll();
          } catch (error) { setOrbitInlineStatus('توقف ORBIT ناموفق بود', 'error'); console.warn('ORBIT stop failed:', error); }
          state.skydiveActive = false;
          skydiveHud.hidden = true;
          skydiveBtn.classList.remove('active');
          mainArea.classList.remove('skydive-watching');
          skydivePointer.hidden = true;
          return;
        }

        if (state.skydiveActive || orbitLiveCallActive) return;
        const selection = await requestOrbitPermissionSelection();
        if (!selection) return;
        const permissions = selection.permissions;
        const orbitWarnings = [];
        const api = window.REPLIK_ORBIT;
        if (!api) {
          setOrbitInlineStatus('پل دسکتاپ ORBIT در دسترس نیست', 'error');
          if (selection.screenPickerPromise) selection.screenPickerPromise.then(result => result?.stream?.getTracks().forEach(track => track.stop())).catch(() => {});
          return;
        }

        try {
          if (!await ensureOrbitGeminiKey()) return;
        } catch (error) {
          setOrbitInlineStatus(error?.message || 'کلید Gemini آماده نیست.', 'error');
          return;
        }

        skydiveHud.hidden = false;
        if (el('skydiveUsagePill')) el('skydiveUsagePill').hidden = false;
        el('skydiveStatusText').textContent = 'در حال دریافت مجوزها…';
        try {
          let status = await api.getStatus();
          if (!status.session_active) status = await api.startSession();
          if (!status.session_active) throw new Error('نشست native ORBIT فعال نشد.');

          // Save choices, not active OS grants: permissions are re-applied only
          // after the user presses ORBIT and confirms this dialog.
          await applyOrbitPermission(api, 'app_control', permissions.app_control);
          await applyOrbitPermission(api, 'browser_control', permissions.browser_control);
          await applyOrbitPermission(api, 'microphone_control', permissions.microphone_control);

          let screenReady = !!orbitScreenStream;
          if (permissions.screen_preview && selection.screenPickerPromise) {
            try {
              const pickerResult = await selection.screenPickerPromise;
              if (pickerResult?.error) throw pickerResult.error;
              const stream = pickerResult?.stream;
              if (!stream || !stream.getVideoTracks().length) throw new Error('نمایشگری انتخاب نشد.');
              await api.setPermission('screen_preview', true);
              await attachOrbitScreenStream(stream);
              screenReady = true;
            } catch (error) {
              permissions.screen_preview = false;
              permissions.pointer_control = false;
              await applyOrbitPermission(api, 'screen_preview', false);
              orbitWarnings.push(error?.name === 'NotAllowedError' ? 'اشتراک نمایشگر لغو شد' : 'اشتراک نمایشگر فعال نشد');
              console.warn('ORBIT screen sharing was not enabled:', error);
              screenReady = false;
            }
          } else if (!permissions.screen_preview) {
            await stopOrbitScreenPreview();
            await applyOrbitPermission(api, 'screen_preview', false);
            screenReady = false;
          }

          const fullMonitorReady = screenReady && orbitScreenCaptureSurface === 'monitor';
          let pointerEnabled = permissions.pointer_control && fullMonitorReady;
          if (pointerEnabled) {
            // Enable briefly so the native read-only bounds query can verify that
            // relative pointer mapping is unambiguous on this one-monitor capture.
            await applyOrbitPermission(api, 'pointer_control', true);
            try {
              const bounds = await api.getScreenBounds();
              const video = el('orbitScreenPreviewVideo');
              const aspectMatches = !!video?.videoWidth && !!video?.videoHeight &&
                Math.abs((bounds.width / bounds.height) - (video.videoWidth / video.videoHeight)) <= 0.02;
              pointerEnabled = bounds.monitor_count === 1 && aspectMatches;
            } catch (error) {
              pointerEnabled = false;
              console.warn('ORBIT pointer bounds validation failed:', error);
            }
          }
          await applyOrbitPermission(api, 'pointer_control', pointerEnabled);
          if (permissions.pointer_control && !pointerEnabled) {
            permissions.pointer_control = false;
            orbitWarnings.push(fullMonitorReady
              ? 'کنترل موس به یک نمایشگر با نسبت تصویر منطبق نیاز دارد'
              : 'برای کنترل موس باید نمایشگر کامل انتخاب شود');
          }

          try {
            if (!orbitLiveCallActive) await startOrbitWakeListening();
          } catch (error) {
            permissions.microphone_control = false;
            await applyOrbitPermission(api, 'microphone_control', false);
            orbitWarnings.push('اتصال صوتی Gemini برقرار نشد');
            console.warn('ORBIT Gemini Live did not start:', error);
          }

          saveOrbitPermissionPrefs(permissions);
          status = await api.getStatus();
          state.skydiveActive = true;
          skydiveBtn.classList.add('active');
          mainArea.classList.toggle('skydive-watching', Boolean(state.settings.skydiveVision && screenReady));
          const granted = [];
          if (status.microphone_control && orbitLiveCallActive) granted.push('میکروفون و Gemini Live');
          if (status.screen_preview && screenReady) granted.push('نمایشگر');
          if (status.pointer_control) granted.push('موس');
          if (status.app_control) granted.push('برنامه‌ها');
          if (status.browser_control) granted.push('Chrome');
          const summary = granted.length ? 'ORBIT فعال · ' + granted.join('، ') : 'ORBIT فعال است؛ هیچ مجوزی انتخاب نشد.';
          el('skydiveStatusText').textContent = [summary, ...orbitWarnings].join(' · ');
          window.REPLIK_ORBIT_HUD?.([summary, ...orbitWarnings].join(' · '));
        } catch (error) {
          try { await stopOrbitLiveCall(); stopOrbitScreenPreview(); await api.stopAll(); } catch (_) {}
          state.skydiveActive = false;
          skydiveBtn.classList.remove('active');
          mainArea.classList.remove('skydive-watching');
          skydiveHud.hidden = false;
          setOrbitInlineStatus('فعال‌سازی ORBIT ناموفق بود', 'error');
          el('skydiveStatusText').title = error?.message || String(error);
          console.warn('ORBIT activation failed:', error);
        }
      }

      skydiveBtn.addEventListener('click', () => { void toggleORBIT(); });
      el('skydiveStopBtn').addEventListener('click', () => { void toggleORBIT(false); });
      if (el('skydiveUsageClose')) {
        el('skydiveUsageClose').addEventListener('click', () => {
          el('skydiveUsagePill').hidden = true;
        });
      }

      // Interactive Sidebar Subviews
      function renderSubview(nav) {
        if (nav === 'prs') {
          subviewPanel.innerHTML = `
            <div class="subview-header">
              <h2 class="subview-title">Pull requests</h2>
              <button class="composer-pill-btn" type="button" id="backToChatBtn">Back to chat</button>
            </div>
            <div class="subview-grid">
              <div class="subview-card">
                <span class="status-chip">Ready for review</span>
                <div class="subview-card-title">feat: add dark settings modal</div>
                <div class="subview-card-desc">replic-ai-web • #142 opened 2h ago</div>
                <button class="connector-btn" style="margin-top:8px;width:fit-content;" type="button" data-review-pr="Review PR #142 in replic-ai-web">Review with REPLIK</button>
              </div>
              <div class="subview-card">
                <span class="status-chip">Checks passed</span>
                <div class="subview-card-title">fix: RTL layout alignment in lobby</div>
                <div class="subview-card-desc">luno-assistant • #89 opened yesterday</div>
                <button class="connector-btn" style="margin-top:8px;width:fit-content;" type="button" data-review-pr="Review PR #89 in luno-assistant">Review with REPLIK</button>
              </div>
            </div>`;
          subviewPanel.querySelectorAll('[data-review-pr]').forEach((b) => {
            b.addEventListener('click', () => {
              switchView('chat');
              composerInput.value = b.getAttribute('data-review-pr');
              composerInput.dispatchEvent(new Event('input'));
              sendMessage();
            });
          });
        } else if (nav === 'scheduled') {
          subviewPanel.innerHTML = `
            <div class="subview-header">
              <h2 class="subview-title">Scheduled tasks</h2>
              <button class="composer-pill-btn" type="button" id="backToChatBtn">Back to chat</button>
            </div>
            <div class="subview-grid">
              ${state.scheduledTasks.map((t, i) => `
                <div class="subview-card">
                  <div style="display:flex;align-items:center;justify-content:space-between;">
                    <span class="status-chip">${t.active ? 'Active' : 'Paused'}</span>
                    <button class="toggle-switch ${t.active ? 'on' : ''}" type="button" data-sched-toggle="${i}"><span class="toggle-knob"></span></button>
                  </div>
                  <div class="subview-card-title">${t.title}</div>
                  <div class="subview-card-desc">${t.desc}</div>
                </div>
              `).join('')}
            </div>`;
          subviewPanel.querySelectorAll('[data-sched-toggle]').forEach((b) => {
            b.addEventListener('click', () => {
              const i = Number(b.getAttribute('data-sched-toggle'));
              state.scheduledTasks[i].active = !state.scheduledTasks[i].active;
              renderSubview('scheduled');
            });
          });
        } else if (nav === 'plugins') {
          const items = [
            { key: 'codexSecurity', title: 'REPLIK Security', desc: 'Scan code for vulnerabilities and remediation evidence' },
            { key: 'github', title: 'GitHub', desc: 'Triage PRs, review diffs, and run CI checks' },
            { key: 'linear', title: 'Linear', desc: 'Sync issues, summarize sprints, and link commits' },
            { key: 'drive', title: 'Google Drive', desc: 'Read architecture docs and product specs' }
          ];
          subviewPanel.innerHTML = `
            <div class="subview-header">
              <h2 class="subview-title">Plugins & Integrations</h2>
              <button class="composer-pill-btn" type="button" id="backToChatBtn">Back to chat</button>
            </div>
            <div class="subview-grid">
              ${items.map((p) => {
                const on = state.settings.connectors[p.key];
                return `
                  <div class="subview-card">
                    <div style="display:flex;align-items:center;justify-content:space-between;">
                      <span class="status-chip">${on ? 'Enabled' : 'Available'}</span>
                      <button class="connector-btn ${on ? 'connected' : ''}" type="button" data-plugin-key="${p.key}">${on ? 'Enabled' : 'Enable'}</button>
                    </div>
                    <div class="subview-card-title">${p.title}</div>
                    <div class="subview-card-desc">${p.desc}</div>
                  </div>`;
              }).join('')}
            </div>`;
          subviewPanel.querySelectorAll('[data-plugin-key]').forEach((b) => {
            b.addEventListener('click', () => {
              const k = b.getAttribute('data-plugin-key');
              state.settings.connectors[k] = !state.settings.connectors[k];
              renderSubview('plugins');
            });
          });        } else if (nav === 'explore') {
          const templates = [
            { title: 'Full-stack Next.js starter', desc: 'Scaffold routes, auth, and Postgres schema', prompt: 'Scaffold a Next.js App Router starter with auth and database schema' },
            { title: 'Automated PR reviewer', desc: 'Inspect diffs for edge cases and tests', prompt: 'Review my latest pull request for edge cases and missing tests' },
            { title: 'REPLIK Security scan', desc: 'Audit workspace for vulnerabilities', prompt: 'Run a read-only REPLIK Security scan on this project' },
            { title: 'Refactor & add tests', desc: 'Clean up modules and add unit coverage', prompt: 'Refactor core utilities and write unit tests' }
          ];
          subviewPanel.innerHTML = `
            <div class="subview-header">
              <h2 class="subview-title">Explore templates</h2>
              <button class="composer-pill-btn" type="button" id="backToChatBtn">Back to chat</button>
            </div>
            <div class="subview-grid">
              ${templates.map((t) => `
                <div class="subview-card">
                  <span class="status-chip">Template</span>
                  <div class="subview-card-title">${t.title}</div>
                  <div class="subview-card-desc">${t.desc}</div>
                  <button class="connector-btn" style="margin-top:8px;width:fit-content;" type="button" data-use-tpl="${t.prompt}">Use template</button>
                </div>
              `).join('')}
            </div>`;
          subviewPanel.querySelectorAll('[data-use-tpl]').forEach((b) => {
            b.addEventListener('click', () => {
              switchView('chat');
              composerInput.value = b.getAttribute('data-use-tpl');
              composerInput.dispatchEvent(new Event('input'));
              composerInput.focus();
            });
          });
        }
        el('backToChatBtn')?.addEventListener('click', () => switchView('chat'));
      }

      function switchView(nav) {
        state.activeNav = nav;
        document.querySelectorAll('.nav-item').forEach((n) => {
          n.classList.toggle('active', n.getAttribute('data-nav') === nav);
        });

        if (nav === 'chat') {
          subviewPanel.hidden = true;
          composerDock.hidden = false;
          const isEmpty = state.messages.length === 0;
          mainArea.classList.toggle('is-empty-chat', isEmpty);
          emptyHero.hidden = !isEmpty;
          chatThread.hidden = isEmpty;
        } else {
          mainArea.classList.remove('is-empty-chat');
          emptyHero.hidden = true;
          chatThread.hidden = true;
          composerDock.hidden = true;
          renderSubview(nav);
          subviewPanel.hidden = false;
        }
      }

      document.querySelectorAll('.nav-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const nav = btn.getAttribute('data-nav');
          if (nav === 'chat' && state.activeNav === 'chat' && state.messages.length > 0) {
            replikConversationId = null;
            persistLastConversation(null);
            state.messages = [];
            chatThread.innerHTML = '';
            closeArtifactPanel();
          }
          switchView(nav);
        });
      });

      // Right-Side Split-Screen Artifact / File Panel Controller
      const artifactPanel = el('artifactPanel');
      const artifactTitle = el('artifactTitle');
      const artifactBadge = el('artifactBadge');
      const artifactBody = el('artifactBody');
      const artifactTabPreview = el('artifactTabPreview');
      const artifactTabCode = el('artifactTabCode');
      const artifactCopyBtn = el('artifactCopyBtn');
      const artifactCloseBtn = el('artifactCloseBtn');

      function renderArtifactBody() {
        const file = fileRegistry.get(activeArtifactId);
        if (!file) return;

        artifactTabPreview.classList.toggle('active', activeArtifactTab === 'preview');
        artifactTabCode.classList.toggle('active', activeArtifactTab === 'code');

        if (activeArtifactTab === 'code') {
          const pre = document.createElement('pre');
          pre.className = 'artifact-code-view';
          pre.textContent = file.content || ('// ' + file.name + ' (' + file.meta + ')');
          artifactBody.innerHTML = '';
          artifactBody.appendChild(pre);
          return;
        }

        if (file.kind === 'image' && file.dataUrl) {
          artifactBody.innerHTML =
            '<div class="artifact-preview-frame" style="text-align:center;">' +
              '<img class="artifact-image-preview" src="' + file.dataUrl + '" alt="' + file.name.replace(/"/g, '&quot;') + '" />' +
              '<div style="margin-top:10px;font-size:12px;color:var(--text-secondary);">' + file.name.replace(/</g, '&lt;') + ' • ' + file.meta + '</div>' +
            '</div>';
        } else if (file.kind === 'html') {
          const frame = document.createElement('iframe');
          frame.className = 'artifact-preview-frame';
          frame.style.width = '100%';
          frame.style.height = '100%';
          frame.style.minHeight = '420px';
          frame.style.padding = '0';
          frame.style.border = '1px solid var(--border-subtle)';
          frame.setAttribute('sandbox', 'allow-scripts');
          const rawHtml = file.content || '';
          frame.srcdoc = /<html/i.test(rawHtml)
            ? rawHtml
            : ['<!doctype ht', 'ml><ht', 'ml><bo', 'dy style="margin:0;background:#0f1013;color:#f4f4f6;font-family:Inter,sans-serif;">', rawHtml, '</bo', 'dy></ht', 'ml>'].join('');
          artifactBody.innerHTML = '';
          artifactBody.appendChild(frame);
        } else if (file.kind === 'markdown') {
          const lines = (file.content || '').split('\n').map((ln) => {
            const safe = ln.replace(/</g, '&lt;');
            if (safe.startsWith('# ')) return '<h3 style="margin:0 0 10px;font-size:16px;">' + safe.slice(2) + '</h3>';
            if (safe.startsWith('## ')) return '<h4 style="margin:14px 0 6px;font-size:13.5px;color:#93c5fd;">' + safe.slice(3) + '</h4>';
            if (safe.startsWith('- ')) return '<div style="margin:4px 0;padding-left:10px;color:var(--text-secondary);">• ' + safe.slice(2) + '</div>';
            if (!safe.trim()) return '<div style="height:8px;"></div>';
            return '<p style="margin:0 0 8px;line-height:1.65;font-size:13px;color:var(--text-primary);">' + safe + '</p>';
          }).join('');
          artifactBody.innerHTML = '<div class="artifact-preview-frame">' + lines + '</div>';
        } else {
          const pre = document.createElement('pre');
          pre.className = 'artifact-code-view';
          pre.textContent = file.content || ('// ' + file.name);
          artifactBody.innerHTML = '';
          artifactBody.appendChild(pre);
        }
      }

      function openArtifactPanel(fileId) {
        const file = fileRegistry.get(fileId);
        if (!file) return;
        activeArtifactId = fileId;
        activeArtifactTab = file.kind === 'code' ? 'code' : 'preview';
        artifactTitle.textContent = file.name;
        artifactBadge.textContent = file.badge || 'FILE';
        artifactPanel.hidden = false;

        document.querySelectorAll('.chat-file-card').forEach((card) => {
          card.classList.toggle('active', card.getAttribute('data-file-id') === fileId);
        });
        renderArtifactBody();
      }

      function closeArtifactPanel() {
        if (!artifactPanel) return;
        artifactPanel.hidden = true;
        activeArtifactId = null;
        document.querySelectorAll('.chat-file-card.active').forEach((card) => card.classList.remove('active'));
      }

      if (artifactTabPreview) {
        artifactTabPreview.addEventListener('click', () => {
          activeArtifactTab = 'preview';
          renderArtifactBody();
        });
      }
      if (artifactTabCode) {
        artifactTabCode.addEventListener('click', () => {
          activeArtifactTab = 'code';
          renderArtifactBody();
        });
      }
      if (artifactCopyBtn) {
        artifactCopyBtn.addEventListener('click', () => {
          const file = fileRegistry.get(activeArtifactId);
          if (!file) return;
          const payload = file.content || file.name;
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(payload).catch(() => {});
          }
          showToast('Copied ' + file.name);
        });
      }
      if (artifactCloseBtn) {
        artifactCloseBtn.addEventListener('click', closeArtifactPanel);
      }

      function renderFileCardsHtml(files) {
        if (!files || !files.length) return '';
        return '<div class="chat-files-row" dir="ltr">' + files.map((f) =>
          '<button class="chat-file-card" type="button" data-file-id="' + f.id + '">' +
            '<span class="chat-file-icon">' + f.icon + '</span>' +
            '<span class="chat-file-meta">' +
              '<span class="chat-file-name">' + f.name.replace(/</g, '&lt;') + '</span>' +
              '<span class="chat-file-sub">' + f.badge + ' • ' + f.meta + '</span>' +
            '</span>' +
          '</button>'
        ).join('') + '</div>';
      }

      function bindFileCards(container) {
        container.querySelectorAll('.chat-file-card').forEach((card) => {
          card.addEventListener('click', () => {
            const fid = card.getAttribute('data-file-id');
            if (activeArtifactId === fid && !artifactPanel.hidden) {
              closeArtifactPanel();
            } else {
              openArtifactPanel(fid);
            }
          });
        });
      }

      // Composer input & send
      composerInput.addEventListener('input', () => {
        composerInput.style.height = 'auto';
        composerInput.style.height = Math.min(composerInput.scrollHeight, 140) + 'px';
        syncComposerPrimaryAction();
      });
      syncComposerPrimaryAction();

      const replikAvatarHtml = '<img src="./skydive-logo.png" alt="REPLIK" width="18" height="18" style="object-fit:contain;">';

      const msgActionsHtml =
        '<div class="msg-actions" dir="ltr">' +
          '<button class="msg-action-btn" type="button" data-msg-act="copy" title="Copy" aria-label="Copy response">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>' +
          '</button>' +
          '<button class="msg-action-btn" type="button" data-msg-act="like" title="Good response" aria-label="Good response">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"></path></svg>' +
          '</button>' +
          '<button class="msg-action-btn" type="button" data-msg-act="dislike" title="Bad response" aria-label="Bad response">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 15v4a3 3 0 0 0 3 3l4-9V2H5.72a2 2 0 0 0-2 1.7l-1.38 9a2 2 0 0 0 2 2.3zm7-13h2.67A2.31 2.31 0 0 1 22 4v7a2.31 2.31 0 0 1-2.33 2H17"></path></svg>' +
          '</button>' +
          '<button class="msg-action-btn" type="button" data-msg-act="regen" title="Regenerate" aria-label="Regenerate response">' +
            '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"></path></svg>' +
          '</button>' +
        '</div>';

      function bindMsgActions(bodyEl, replyText, origPrompt, origAtts) {
        const copyBtn = bodyEl.querySelector('[data-msg-act="copy"]');
        const likeBtn = bodyEl.querySelector('[data-msg-act="like"]');
        const dislikeBtn = bodyEl.querySelector('[data-msg-act="dislike"]');
        const regenBtn = bodyEl.querySelector('[data-msg-act="regen"]');
        const speakBtn = bodyEl.querySelector('[data-msg-act="speak"]');
        if (speakBtn) speakBtn.addEventListener('click', () => {
          const utterance = new SpeechSynthesisUtterance(replyText || bodyEl.querySelector('.msg-reply-text')?.textContent || '');
          utterance.lang = /[\\u0600-\\u06FF]/.test(utterance.text) ? 'fa-IR' : 'en-US';
          window.speechSynthesis?.cancel();
          window.speechSynthesis?.speak(utterance);
        });
        if (copyBtn) {
          copyBtn.addEventListener('click', () => {
            const plain = bodyEl.querySelector('.msg-reply-text')?.textContent || '';
            if (navigator.clipboard && navigator.clipboard.writeText) {
              navigator.clipboard.writeText(plain).catch(() => {});
            }
            showToast('Copied to clipboard');
          });
        }
        if (likeBtn && dislikeBtn) {
          likeBtn.addEventListener('click', () => {
            likeBtn.classList.toggle('active');
            dislikeBtn.classList.remove('active');
          });
          dislikeBtn.addEventListener('click', () => {
            dislikeBtn.classList.toggle('active');
            likeBtn.classList.remove('active');
          });
        }
        if (regenBtn) {
          regenBtn.addEventListener('click', () => {
            composerInput.value = origPrompt || '';
            composerInput.dispatchEvent(new Event('input'));
            sendMessage();
          });
        }
      }

      let replikConversationId = null;
      const REPLIK_LAST_CONVERSATION_KEY = 'replik-desktop-last-conversation-v1';
      const REPLIK_NEW_CHAT_SENTINEL = '__new__';
      let historyRestoreAttempted = false;
      function persistLastConversation(id) {
        try {
          localStorage.setItem(REPLIK_LAST_CONVERSATION_KEY, id ? String(id) : REPLIK_NEW_CHAT_SENTINEL);
        } catch (error) {
          console.warn('REPLIK could not persist the active conversation ID:', error);
        }
      }
      function readLastConversation() {
        try { return localStorage.getItem(REPLIK_LAST_CONVERSATION_KEY); }
        catch (_) { return null; }
      }
      let replikBusy = false;
      let orbitBrowserContext = "";
      const replikApi = () => {
        if (typeof API_BASE_URL === 'undefined' || typeof Auth === 'undefined' || !Auth.get()) {
          showToast('برای استفاده از چت ابتدا وارد حساب REPLIK شو.');
          if (typeof Auth === 'undefined' || !Auth.get()) location.href = '/auth.html';
          throw new Error('ورود به حساب لازم است.');
        }
        return API_BASE_URL;
      };
      function renderReplikMessage(role, text, meta = {}) {
        const node = document.createElement('div');
        const isUser = role === 'user';
        node.className = isUser ? 'msg-user' : 'msg-assistant';
        const content = document.createElement('div');
        content.className = isUser ? 'msg-user-text' : 'msg-reply-text';
        content.style.whiteSpace = 'pre-wrap';
        content.textContent = text;
        content.dir = /[\\u0600-\\u06FF]/.test(text) ? 'rtl' : 'auto';
        if (isUser) {
          node.appendChild(content);
          const actions = document.createElement('div');
          actions.className = 'msg-actions';
          actions.dir = 'ltr';
          actions.innerHTML = '<button class="msg-action-btn" type="button" data-msg-act="copy-user" title="Copy message" aria-label="Copy message"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg></button>';
          actions.querySelector('[data-msg-act="copy-user"]').addEventListener('click', () => navigator.clipboard?.writeText(text).then(() => showToast('Copied to clipboard')).catch(() => showToast('Clipboard unavailable')));
          chatThread.append(node, actions);
        } else {
          const avatar = document.createElement('div');
          avatar.className = 'msg-avatar';
          avatar.innerHTML = replikAvatarHtml;
          const body = document.createElement('div');
          body.className = 'msg-body';
          body.appendChild(content);
          body.insertAdjacentHTML('beforeend', msgActionsHtml.replace('</div>', '<button class="msg-action-btn" type="button" data-msg-act="speak" title="Read aloud" aria-label="Read response aloud"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 5 6 9H3v6h3l5 4z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13"/></svg></button></div>'));
          node.append(avatar, body);
          bindMsgActions(body, text, meta.prompt || state.messages.filter(m => m.role === 'user').at(-1)?.text || '', meta.attachments || []);
        }
        chatThread.appendChild(node);
        chatThread.scrollTop = chatThread.scrollHeight;
      }
      function renderReplikRecents(items) {
        state.chatRecords = items || [];
        state.recents = state.chatRecords.slice(0, 8).map(item => item.title || 'گفتگوی جدید');
        const host = el('recentsList');
        if (!host) return;
        host.replaceChildren();
        state.chatRecords.slice(0, 8).forEach(item => {
          const button = document.createElement('button');
          button.className = 'recent-item';
          button.type = 'button';
          button.textContent = item.title || 'گفتگوی جدید';
          button.addEventListener('click', () => loadReplikConversation(item._id));
          host.appendChild(button);
        });
      }
      async function loadReplikHistory() {
        try {
          const base = replikApi();
          const response = await fetch(base + '/ai/conversations', { headers: Auth.headers(), cache: 'no-store' });
          const data = await response.json().catch(() => ({}));
          if (!response.ok) throw new Error(data.message || 'بارگذاری تاریخچه گفتگوها ناموفق بود.');
          const conversations = data.conversations || [];
          renderReplikRecents(conversations);

          // Restore the last opened thread after authentication. A deliberate
          // "New chat" choice is persisted as a sentinel so it stays empty.
          if (!historyRestoreAttempted) {
            historyRestoreAttempted = true;
            const savedId = readLastConversation();
            if (savedId !== REPLIK_NEW_CHAT_SENTINEL) {
              let restored = savedId ? await loadReplikConversation(savedId, { silent: true }) : false;
              if (!restored && conversations.length) {
                const latestId = conversations[0]._id;
                if (latestId) restored = await loadReplikConversation(latestId, { silent: true });
              }
              if (!restored && !savedId && !conversations.length) persistLastConversation(null);
            }
          }
        } catch (error) {
          if (error.message !== 'ورود به حساب لازم است.') showToast(error.message || 'تاریخچه گفتگوها دریافت نشد.');
        }
      }
      async function loadReplikConversation(id, options = {}) {
        if (replikBusy) return false;
        try {
          const base = replikApi();
          const response = await fetch(base + '/ai/conversations/' + encodeURIComponent(id), { headers: Auth.headers(), cache: 'no-store' });
          const data = await response.json().catch(() => ({}));
          if (!response.ok || !data.conversation) throw new Error(data.message || 'بازکردن گفتگو ناموفق بود.');
          replikConversationId = id;
          persistLastConversation(id);
          state.messages = [];
          chatThread.replaceChildren();
          (data.conversation.messages || []).forEach(message => {
            const role = message.role === 'user' ? 'user' : 'assistant';
            renderReplikMessage(role, message.content || '');
            state.messages.push({ role, text: message.content || '' });
          });
          mainArea.classList.remove('is-empty-chat');
          emptyHero.hidden = true;
          chatThread.hidden = false;
          switchView('chat');
          if (!options.silent) showToast('گفتگو بارگذاری شد.');
          return true;
        } catch (error) {
          if (!options.silent) showToast(error.message || 'بارگذاری گفتگو انجام نشد.');
          return false;
        }
      }
      // Screen sharing stays local until a chat message is sent. Only one still frame is uploaded per message.
      let orbitScreenStream = null;
      let orbitScreenCaptureSurface = null;
      let orbitScreenStopping = false;
      function stopOrbitScreenPreview() {
        const stream = orbitScreenStream;
        orbitScreenStream = null;
        orbitScreenCaptureSurface = null;
        const video = el('orbitScreenPreviewVideo');
        if (video) { video.pause(); video.srcObject = null; video.hidden = true; }
        const status = el('orbitScreenPreviewStatus');
        if (status) status.textContent = 'Screen preview off';
        const button = el('orbitScreenPreviewBtn');
        if (button) button.textContent = 'Share full monitor';
        const pointerTest = el('orbitTestPointerBtn');
        if (pointerTest) pointerTest.disabled = true;
        stopOrbitLiveScreenFrames();
        if (stream) stream.getTracks().forEach(track => { try { track.stop(); } catch (_) {} });
        const api = window.REPLIK_ORBIT;
        if (api && !orbitScreenStopping) {
          orbitScreenStopping = true;
          return Promise.resolve()
            .then(() => api.setPermission('pointer_control', false))
            .catch(error => { console.warn('ORBIT pointer permission revoke after screen-share stop failed:', error); })
            .then(() => api.setPermission('screen_preview', false))
            .catch(error => { console.warn('ORBIT screen-preview permission revoke failed:', error); })
            .finally(() => { orbitScreenStopping = false; });
        }
        return Promise.resolve();
      }
      async function captureOrbitScreenFrame() {
        const video = el('orbitScreenPreviewVideo');
        if (!orbitScreenStream || !video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
        const scale = Math.min(1, 1280 / video.videoWidth, 720 / video.videoHeight);
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(video.videoWidth * scale));
        canvas.height = Math.max(1, Math.round(video.videoHeight * scale));
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) return null;
        context.drawImage(video, 0, 0, canvas.width, canvas.height);
        return canvas.toDataURL('image/jpeg', 0.65);
      }

      async function runOrbitChatCommand(rawCommand) {
        const match = rawCommand.trim().match(/^\/orbit(?:\s+(.*))?$/i);
        if (!match) return null;
        const command = (match[1] || 'help').trim().toLowerCase();
        const api = window.REPLIK_ORBIT;
        if (!api) return 'فرمان‌های ORBIT فقط در نسخه دسکتاپ REPLIK در دسترس هستند.';
        if (command === 'help') return 'فرمان‌های ORBIT: /orbit status ، /orbit start ، /orbit apps on ، /orbit apps off ، /orbit open chrome|telegram|notepad|calculator|explorer|paint ، /orbit search عبارت ، /orbit url https://… ، /orbit browser start ، /orbit browser tabs ، /orbit browser inspect <tabId> ، /orbit browser go <tabId> <url> ، /orbit browser fill <tabId> <index> <text> ، /orbit pointer on/off ، /orbit stop';
        if (command === 'status') {
          const s = await api.getStatus();
          return [
            'وضعیت ORBIT:',
            'نشست: ' + (s.session_active ? 'فعال' : 'غیرفعال'),
            'اجرای برنامه‌ها: ' + (s.app_control ? 'فعال' : 'خاموش'),
            'کنترل مرورگر: ' + (s.browser_control ? 'فعال' : 'خاموش'),
            'کنترل موس: ' + (s.pointer_control ? (s.pointer_owner === 'user' ? 'مجاز، در اختیار کاربر' : 'مجاز، در اختیار ORBIT') : 'خاموش'),
            'پیش‌نمایش صفحه: ' + (s.screen_preview ? 'فعال' : 'خاموش'),
            'توقف اضطراری: /orbit stop'
          ].join('\n');
        }
        if (command === 'start') {
          const s = await api.startSession();
          return s.session_active ? 'نشست ORBIT فعال شد. هیچ دسترسی‌ای به‌صورت خودکار روشن نشده است.' : 'نشست ORBIT فعال نشد.';
        }
        if (command === 'apps off') {
          await api.setPermission('app_control', false);
          return 'مجوز اجرای برنامه‌ها لغو شد.';
        }
        if (command === 'apps on') {
          const s = await api.getStatus();
          if (!s.session_active) return 'ابتدا /orbit start را اجرا کن.';
          if (!window.confirm('اجازه می‌دهی ORBIT برنامه‌های مجاز ویندوز و نشانی‌های وب را باز کند؟')) return 'فعال‌سازی اجرای برنامه‌ها لغو شد.';
          await api.setPermission('app_control', true);
          return 'مجوز اجرای برنامه‌ها فعال شد.';
        }
        if (command.startsWith('open ')) {
          const appId = command.slice(5).trim();
          if (!['chrome','google','telegram','notepad','calculator','calc','explorer','paint','mspaint'].includes(appId)) return 'نام برنامه در فهرست مجاز نیست.';
          await api.openApp(appId);
          return 'درخواست بازکردن برنامه ارسال شد: ' + appId;
        }
        if (command.startsWith('search ')) {
          const query = rawCommand.trim().replace(/^\/orbit\s+/i, '').slice(7).trim();
          if (!query) return 'عبارت جست‌وجو را بعد از search بنویس.';
          await api.googleSearch(query);
          return 'جست‌وجوی گوگل باز شد: ' + query;
        }
        if (command.startsWith('url ')) {
          const url = rawCommand.trim().replace(/^\/orbit\s+/i, '').slice(4).trim();
          await api.openUrl(url);
          return 'درخواست بازکردن نشانی ارسال شد.';
        }
        if (command === 'browser start') {
          const s = await api.getStatus();
          if (!s.session_active || !s.browser_control) return 'ابتدا نشست را فعال و مجوز مستقل کنترل مرورگر را از تنظیمات ORBIT روشن کن.';
          await api.startBrowser();
          return 'Chrome اختصاصی ORBIT آماده شد. این مرورگر از پروفایل جداگانه استفاده می‌کند.';
        }
        if (command === 'browser tabs') {
          const tabs = await api.browserTabs();
          return 'تب‌های Chrome:\n' + JSON.stringify(tabs, null, 2);
        }
        if (command.startsWith('browser inspect ')) {
          const tabId = rawCommand.trim().split(/\s+/)[3];
          if (!tabId) return 'شناسه تب را وارد کن: /orbit browser inspect <tabId>';
          const controls = await api.browserInspect(tabId);
          return 'عناصر قابل‌مشاهده صفحه (حداکثر ۶۰ مورد):\n' + JSON.stringify(controls, null, 2);
        }
        if (command.startsWith('browser go ')) {
          const parts = rawCommand.trim().split(/\s+/);
          if (parts.length < 5) return 'نشانی را کامل وارد کن: /orbit browser go <tabId> <https://...>';
          await api.browserNavigate(parts[3], parts.slice(4).join(' '));
          return 'درخواست جابه‌جایی تب به نشانی داده شد.';
        }
        if (command.startsWith('browser fill ')) {
          const parts = rawCommand.trim().split(/\s+/);
          if (parts.length < 6) return 'متن را کامل وارد کن: /orbit browser fill <tabId> <index> <text>';
          const index = Number(parts[4]);
          if (!Number.isInteger(index)) return 'شماره کادر باید عدد صحیح باشد.';
          const result = await api.browserFillTextbox(parts[3], index, parts.slice(5).join(' '));
          if (!result?.ok) return 'کادر متنی پیدا نشد یا قابل ویرایش نبود: ' + JSON.stringify(result);
          return 'متن در کادر وارد شد؛ هیچ دکمه‌ای فشرده و هیچ پیامی ارسال نشد.';
        }
        if (command === 'pointer off') {
          await api.setPermission('pointer_control', false);
          return 'مجوز کنترل موس لغو شد.';
        }
        if (command === 'pointer on') {
          const s = await api.getStatus();
          if (!s.session_active) return 'ابتدا /orbit start را اجرا کن.';
          if (!window.confirm('اجازه می‌دهی ORBIT نشانگر موس را کنترل کند؟ هر حرکت انسانی فوراً کنترل را به تو برمی‌گرداند.')) {
            return 'فعال‌سازی کنترل موس لغو شد.';
          }
          await api.setPermission('pointer_control', true);
          return 'مجوز کنترل موس فعال شد. هر زمان موس را حرکت بدهی، کنترل فوراً به تو واگذار می‌شود.';
        }
        if (command === 'stop') {
          orbitBrowserContext = '';
          stopOrbitScreenPreview();
          await api.stopAll();
          return 'توقف اضطراری انجام شد؛ نشست و همه مجوزهای ORBIT خاموش شدند.';
        }
        return 'فرمان ناشناخته است. برای راهنما /orbit help را بفرست.';
      }

      function renderOrbitActionProposal(proposal) {
        if (!proposal || !['move_pointer', 'click_primary', 'open_app', 'google_search', 'open_url', 'browser_start', 'browser_list_tabs', 'browser_navigate', 'browser_inspect', 'browser_fill_textbox', 'browser_click_control'].includes(proposal.action)) return;
        const card = document.createElement('section');
        card.className = 'msg-assistant';
        card.style.cssText = 'margin:12px 0;padding:14px;border:1px solid var(--border-color,rgba(255,255,255,.16));border-radius:12px;background:var(--surface-secondary,rgba(255,255,255,.04));';
        const title = document.createElement('strong');
        title.textContent = 'پیشنهاد اقدام ORBIT · نیازمند بررسی';
        const action = document.createElement('p');
        const actionLabels = {
          move_pointer: 'حرکت نشانگر به مختصات نسبی تصویر (۰ تا ۱۰۰۰): ' + proposal.x + '، ' + proposal.y,
          click_primary: 'حرکت به هدف و کلیک اصلی: ' + proposal.target + ' · مختصات: ' + proposal.x + '، ' + proposal.y,
          open_app: 'بازکردن برنامه: ' + proposal.app_id,
          google_search: 'جست‌وجوی گوگل: ' + proposal.query,
          open_url: 'بازکردن نشانی: ' + proposal.url,
          browser_start: 'راه‌اندازی Chrome اختصاصی ORBIT',
          browser_list_tabs: 'دریافت فهرست تب‌های Chrome',
          browser_navigate: 'رفتن به نشانی در تب ' + proposal.target_id + ': ' + proposal.url,
          browser_inspect: 'بررسی عناصر قابل‌مشاهده تب ' + proposal.target_id,
          browser_fill_textbox: 'واردکردن متن در کادر ' + proposal.index + ' از تب ' + proposal.target_id + ': ' + proposal.text,
          browser_click_control: 'کلیک روی دکمه «' + proposal.label + '» در تب ' + proposal.target_id
        };
        action.textContent = actionLabels[proposal.action];
        const target = document.createElement('p');
        target.textContent = proposal.target ? 'هدف: ' + proposal.target : '';
        const reason = document.createElement('p');
        reason.textContent = 'دلیل: ' + proposal.reason;
        const confirmation = document.createElement('p');
        confirmation.textContent = proposal.confirmation ? 'خلاصه اقدام برای تأیید نهایی: ' + proposal.confirmation : '';
        confirmation.style.cssText = 'white-space:pre-wrap;overflow-wrap:anywhere;font-weight:600;';
        const note = document.createElement('p');
        note.textContent = 'این فقط پیشنهاد است و هنوز اجرا نشده. برای اجرای آن باید خودت تأیید کنی.';
        note.style.opacity = '.75';
        const timeline = document.createElement('ol');
        timeline.setAttribute('aria-label', 'گزارش مراحل اجرای ORBIT');
        timeline.style.cssText = 'display:grid;gap:6px;margin:10px 0 0;padding:0;list-style:none;font-size:12px;line-height:1.6;';
        function recordActionEvent(kind, detail) {
          const labels = { step: 'مرحله', confirm: 'تأیید', done: 'تکمیل', failed: 'ناموفق', cancelled: 'لغو' };
          const marks = { step: '•', confirm: '✓', done: '✓', failed: '!', cancelled: '–' };
          const item = document.createElement('li');
          item.dataset.event = kind;
          item.style.cssText = 'padding:5px 8px;border-radius:7px;background:var(--surface-primary,rgba(255,255,255,.035));overflow-wrap:anywhere;';
          const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          item.textContent = marks[kind] + ' ' + time + ' · ' + labels[kind] + ': ' + detail;
          if (kind === 'done' || kind === 'confirm') item.style.color = 'var(--success,#34d399)';
          else if (kind === 'failed') item.style.color = 'var(--danger,#f87171)';
          timeline.appendChild(item);
          timeline.scrollTop = timeline.scrollHeight;
        }
        recordActionEvent('step', 'پیشنهاد از مدل دریافت شد؛ منتظر تأیید صریح کاربر است.');
        card.append(title, action);
        if (target.textContent) card.appendChild(target);
        card.append(reason);
        if (confirmation.textContent) card.appendChild(confirmation);
        card.append(note, timeline);
        if (['move_pointer', 'click_primary', 'open_app', 'google_search', 'open_url', 'browser_start', 'browser_list_tabs', 'browser_navigate', 'browser_inspect', 'browser_fill_textbox', 'browser_click_control'].includes(proposal.action)) {
          const controls = document.createElement('div');
          controls.style.cssText = 'display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;';
          const approve = document.createElement('button');
          approve.type = 'button';
          approve.className = 'connector-btn';
          approve.textContent = 'تأیید و اجرا';
          const reject = document.createElement('button');
          reject.type = 'button';
          reject.className = 'connector-btn';
          reject.textContent = 'رد پیشنهاد';
          approve.addEventListener('click', async () => {
            approve.disabled = true;
            reject.disabled = true;
            recordActionEvent('step', 'کاربر اجرای پیشنهاد را انتخاب کرد؛ دسترسی‌ها در حال بررسی هستند.');
            try {
              const api = window.REPLIK_ORBIT;
              const status = await api.getStatus();
              const isBrowserAction = proposal.action.startsWith('browser_');
              const isPointerAction = proposal.action === 'move_pointer' || proposal.action === 'click_primary';
              if (!status.session_active || (isPointerAction ? (!status.pointer_control || !status.screen_preview) : (isBrowserAction ? !status.browser_control : !status.app_control))) throw new Error(isPointerAction ? 'نشست، مجوز موس یا پیش‌نمایش صفحه فعال نیست. ابتدا صفحه کامل نمایشگر را به اشتراک بگذار.' : isBrowserAction ? 'نشست یا مجوز مستقل کنترل مرورگر فعال نیست.' : 'نشست یا مجوز اجرای برنامه‌ها فعال نیست.');
              const approvalText = [action.textContent, reason.textContent, confirmation.textContent].filter(Boolean).join('\n');
              if (!window.confirm('این اقدام را با جزئیات زیر اجرا کنم؟\n\n' + approvalText)) throw new Error('اجرای پیشنهاد لغو شد.');
              recordActionEvent('confirm', 'تأیید نهایی کاربر ثبت شد.');
              let result = null;
              if (isPointerAction) {
                // The approval button and confirmation dialog are physical user
                // input, so the native hook deliberately hands the pointer to
                // the user. Wait for the configured idle hand-back instead of
                // rejecting every approved pointer action immediately.
                const handBackDeadline = Date.now() + 7000;
                recordActionEvent('step', 'در انتظار واگذاری دوباره کنترل موس؛ حرکت و کلیدهای کاربر اولویت دارند.');
                window.REPLIK_ORBIT_HUD?.('پس از تأیید، موس را رها کن تا کنترل به ORBIT برگردد.');
                let pointerStatus = await api.getStatus();
                while (pointerStatus.session_active && pointerStatus.pointer_control && pointerStatus.pointer_owner !== 'orbit' && Date.now() < handBackDeadline) {
                  await new Promise(resolve => setTimeout(resolve, 120));
                  pointerStatus = await api.getStatus();
                }
                if (!pointerStatus.session_active || !pointerStatus.pointer_control || pointerStatus.pointer_owner !== 'orbit') {
                  throw new Error('کنترل موس هنوز در اختیار کاربر است. پس از تأیید، موس و صفحه‌کلید را حدود دو ثانیه رها کن و دوباره تلاش کن.');
                }
                recordActionEvent('step', 'کنترل موس با رعایت اولویت ورودی کاربر به ORBIT برگشت.');
                if (!Number.isInteger(proposal.x) || !Number.isInteger(proposal.y) || proposal.x < 0 || proposal.x > 1000 || proposal.y < 0 || proposal.y > 1000) throw new Error('مختصات هدف معتبر نیست؛ مدل باید x و y عدد صحیح بین ۰ تا ۱۰۰۰ ارائه کند.');
                if (!orbitScreenStream || orbitScreenCaptureSurface !== 'monitor') throw new Error('برای کنترل نشانگر، پیش‌نمایش یک نمایشگر کامل را از تنظیمات ORBIT فعال کن؛ ضبط پنجره یا تب پشتیبانی نمی‌شود.');
                const video = el('orbitScreenPreviewVideo');
                if (!video || !video.videoWidth || !video.videoHeight) throw new Error('فریم زنده نمایشگر آماده نیست.');
                const bounds = await api.getScreenBounds();
                if (bounds.monitor_count !== 1) throw new Error('حرکت نشانگر نسبی فعلاً فقط با یک نمایشگر فعال پشتیبانی می‌شود.');
                const screenAspect = bounds.width / bounds.height;
                const captureAspect = video.videoWidth / video.videoHeight;
                if (!Number.isFinite(screenAspect) || Math.abs(screenAspect - captureAspect) > 0.02) throw new Error('ابعاد تصویر انتخاب‌شده با نمایشگر اصلی تطبیق ندارد؛ برای جلوگیری از کلیک اشتباه، عملیات متوقف شد.');
                recordActionEvent('step', 'نشانگر در حال حرکت به مختصات هدف است.');
                await api.movePointerRelative(proposal.x, proposal.y);
                recordActionEvent('step', 'نشانگر به مختصات هدف رسید.');
                if (proposal.action === 'click_primary') {
                  if (typeof proposal.target !== 'string' || !proposal.target.trim() || typeof proposal.confirmation !== 'string' || proposal.confirmation.trim().length < 8) throw new Error('کلیک بدون عنوان هدف و خلاصهٔ تأیید معتبر مجاز نیست.');
                  const latest = await api.getStatus();
                  if (!latest.session_active || !latest.pointer_control || latest.pointer_owner !== 'orbit') throw new Error('کنترل موس در حین آماده‌سازی به کاربر واگذار شد؛ کلیک لغو شد.');
                  recordActionEvent('step', 'در حال ارسال کلیک اصلی روی هدف تأییدشده است.');
                  await api.clickPrimary();
                  result = { moved_to: { x: proposal.x, y: proposal.y }, clicked: proposal.target, confirmation_required: proposal.confirmation };
                  recordActionEvent('step', 'کلیک اصلی ارسال شد.');
                } else result = { moved_to: { x: proposal.x, y: proposal.y } };
              }
              else if (proposal.action === 'open_app') await api.openApp(proposal.app_id);
              else if (proposal.action === 'google_search') await api.googleSearch(proposal.query);
              else if (proposal.action === 'open_url') await api.openUrl(proposal.url);
              else if (proposal.action === 'browser_start') await api.startBrowser();
              else if (proposal.action === 'browser_list_tabs') result = await api.browserTabs();
              else if (proposal.action === 'browser_navigate') result = await api.browserNavigate(proposal.target_id, proposal.url);
              else if (proposal.action === 'browser_inspect') result = await api.browserInspect(proposal.target_id);
              else if (proposal.action === 'browser_fill_textbox') result = await api.browserFillTextbox(proposal.target_id, proposal.index, proposal.text);
              else if (proposal.action === 'browser_click_control') result = await api.browserClickControl(proposal.target_id, proposal.index, proposal.label, proposal.confirmation);
              if (!isPointerAction) recordActionEvent('step', 'درخواست اقدام به برنامهٔ مجاز ارسال شد.');
              recordActionEvent('done', 'اقدام مورد تأیید تکمیل شد.');
              note.textContent = result === null ? 'درخواست اجرا به Chrome ارسال شد.' : 'نتیجه: ' + JSON.stringify(result);
              if (isBrowserAction) orbitBrowserContext = JSON.stringify({ action: proposal.action, result: result ?? { completed: true } }).slice(0, 24000);
              if (proposal.action === 'browser_fill_textbox' && result?.ok) note.textContent += ' (متن فقط وارد شد؛ ارسال نشد.)';
            } catch (error) {
              const message = error?.message || String(error);
              if (/لغو شد|لغو/i.test(message)) recordActionEvent('cancelled', message);
              else recordActionEvent('failed', message);
              note.textContent = 'اجرا انجام نشد: ' + message;
              approve.disabled = false;
              reject.disabled = false;
            }
          });
          reject.addEventListener('click', () => {
            approve.disabled = true;
            reject.disabled = true;
            recordActionEvent('cancelled', 'پیشنهاد توسط کاربر رد شد؛ هیچ اقدامی اجرا نشد.');
            note.textContent = 'پیشنهاد توسط کاربر رد شد؛ هیچ اقدامی اجرا نشد.';
          });
          controls.append(approve, reject);
          card.appendChild(controls);
        } else {
          const note2 = document.createElement('p');
          note2.textContent = 'اجرای تعامل دیداری هنوز فعال نیست؛ تشخیص دقیق کنترل‌ها و اتصال امن به رابط کاربری در مرحله بعد تکمیل می‌شود.';
          card.appendChild(note2);
        }
        chatThread.appendChild(card);
        chatThread.scrollTop = chatThread.scrollHeight;
      }

      function createAIActivity(prompt) {
        const card = document.createElement('section');
        card.className = 'ai-activity';
        card.dataset.state = 'working';
        card.setAttribute('aria-live', 'polite');
        const steps = document.createElement('ol');
        steps.className = 'ai-activity-steps';
        const head = document.createElement('div');
        head.className = 'ai-activity-head';
        const icon = document.createElement('span');
        icon.className = 'ai-activity-icon';
        icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1m0-12.8-2.1 2.1m-8.6 8.6-2.1 2.1"/><circle cx="12" cy="12" r="4"/></svg>';
        const copy = document.createElement('div'); copy.className = 'ai-activity-copy';
        const title = document.createElement('div'); title.className = 'ai-activity-title'; title.textContent = 'در حال تحلیل درخواست';
        const subtitle = document.createElement('div'); subtitle.className = 'ai-activity-subtitle'; subtitle.textContent = prompt ? 'در حال آماده‌سازی پاسخ متناسب با درخواست شما' : 'در حال آماده‌سازی';
        copy.append(title, subtitle);
        const pulse = document.createElement('span'); pulse.className = 'ai-activity-pulse'; pulse.innerHTML = '<i></i><i></i><i></i>';
        head.append(icon, copy, pulse); card.append(head, steps);
        const history = [];
        const addStep = (label, state = 'active') => {
          const previous = history[history.length - 1];
          if (previous && previous.dataset.state === 'active') previous.dataset.state = 'done';
          const item = document.createElement('li'); item.className = 'ai-activity-step'; item.dataset.state = state; item.textContent = label;
          steps.appendChild(item); history.push(item);
        };
        addStep('تحلیل پیام و آماده‌سازی درخواست');
        return {
          element: card,
          update(label, detail) {
            if (label) title.textContent = String(label).slice(0, 120);
            if (detail) subtitle.textContent = String(detail).slice(0, 180);
            if (label || detail) addStep(detail || label);
          },
          finish(label = 'پاسخ آماده شد') {
            if (history.length) history[history.length - 1].dataset.state = 'done';
            title.textContent = label; subtitle.textContent = 'پردازش این درخواست به پایان رسید';
            card.dataset.state = 'done';
            pulse.hidden = true;
          },
          fail(label = 'پردازش ناموفق بود') {
            title.textContent = label; subtitle.textContent = 'برای جزئیات بیشتر پیام خطا را بررسی کنید';
            card.dataset.state = 'error';
            if (history.length) history[history.length - 1].dataset.state = 'active';
            pulse.hidden = true;
          }
        };
      }

      async function sendMessage(options = {}) {
        const silentVoice = options.silentVoice === true;
        const text = silentVoice ? String(options.prompt || '').trim() : composerInput.value.trim();
        const attachments = state.attachments.slice();
        if (!text && !attachments.length) return;
        if (attachments.length) {
          showToast('ارسال فایل از این رابط هنوز به اتصال پیوست REPLIK وصل نشده است؛ فعلاً پیام متنی بفرست.');
          return;
        }
        if (replikBusy) return;
        if (/^\/orbit(?:\s|$)/i.test(text)) {
          replikBusy = true;
          if (!silentVoice) {
            state.messages.push({ role: 'user', text });
            renderReplikMessage('user', text);
            composerInput.value = '';
            composerInput.style.height = 'auto';
            mainArea.classList.remove('is-empty-chat');
            emptyHero.hidden = true;
            chatThread.hidden = false;
          }
          const pendingOrbit = silentVoice ? null : document.createElement('div');
          if (pendingOrbit) {
            pendingOrbit.className = 'msg-assistant';
            pendingOrbit.textContent = 'در حال اجرای فرمان محلی ORBIT…';
            chatThread.appendChild(pendingOrbit);
          }
          el('sendBtn').disabled = true;
          try {
            const reply = await runOrbitChatCommand(text);
            if (reply === null) throw new Error('فرمان ORBIT شناسایی نشد.');
            if (!silentVoice) {
              state.messages.push({ role: 'assistant', text: reply });
              pendingOrbit?.remove();
              renderReplikMessage('assistant', reply);
            } else {
              window.REPLIK_ORBIT_HUD?.('فرمان محلی انجام شد.');
            }
            speakOrbitReply(reply);
          } catch (error) {
            pendingOrbit?.remove();
            const reply = 'اجرای فرمان ORBIT ناموفق بود: ' + (error?.message || String(error));
            if (!silentVoice) {
              state.messages.push({ role: 'assistant', text: reply });
              renderReplikMessage('assistant', reply);
            } else {
              window.REPLIK_ORBIT_HUD?.('اجرای فرمان محلی ناموفق بود.');
              console.warn('ORBIT local voice command failed:', error);
            }
          } finally {
            replikBusy = false;
            el('sendBtn').disabled = false;
            if (!silentVoice) composerInput.focus();
          }
          return;
        }
        let base;
        try { base = replikApi(); } catch (_) { return; }
        replikBusy = true;
        const prompt = text;
        if (!silentVoice) {
          state.messages.push({ role: 'user', text: prompt });
          renderReplikMessage('user', prompt);
          composerInput.value = '';
          composerInput.style.height = 'auto';
          syncComposerPrimaryAction();
          mainArea.classList.remove('is-empty-chat');
          emptyHero.hidden = true;
          chatThread.hidden = false;
          syncComposerPrimaryAction();
        }
        const activity = silentVoice ? null : createAIActivity(prompt);
        const pending = activity?.element || null;
        if (pending) {
          chatThread.appendChild(pending);
          chatThread.scrollTop = chatThread.scrollHeight;
        }
        el('sendBtn').disabled = true;
        try {
          activity?.update('بررسی وضعیت محیط', 'بررسی دسترسی‌های فعال ORBIT و آماده‌سازی زمینه درخواست');
          let screenFrame = null;
          let orbitActionMode = false;
          let orbitAppMode = false;
          let orbitBrowserMode = false;
          if (orbitScreenStream) {
            try { screenFrame = await captureOrbitScreenFrame(); }
            catch (captureError) { showToast('گرفتن فریم از پیش‌نمایش صفحه ناموفق بود؛ پیام فقط متنی ارسال می‌شود.'); }
            if (!screenFrame) showToast('فریم صفحه آماده نبود؛ پیام فقط متنی ارسال می‌شود.');
          }
          if (window.REPLIK_ORBIT) {
            try {
              const orbitStatus = await window.REPLIK_ORBIT.getStatus();
              orbitAppMode = Boolean(orbitStatus.session_active && orbitStatus.app_control);
              orbitBrowserMode = Boolean(orbitStatus.session_active && orbitStatus.browser_control);
              orbitActionMode = orbitAppMode || orbitBrowserMode || Boolean(screenFrame && orbitStatus.session_active && orbitStatus.pointer_control);
            } catch (_) { orbitActionMode = false; orbitAppMode = false; orbitBrowserMode = false; }
          }
          activity?.update('ارسال درخواست به مدل', 'درخواست برای پردازش به سرویس هوش مصنوعی ارسال شد');
          const response = await fetch(base + '/ai/chat', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', ...Auth.headers() },
            body: JSON.stringify({
              ...(!silentVoice && replikConversationId ? { conversationId: replikConversationId } : {}),
              message: prompt,
              ...(screenFrame ? { screenFrame } : {}),
              ...(orbitActionMode ? { orbitActionMode: true } : {}),
              ...(orbitAppMode ? { orbitAppMode: true } : {}),
              ...(orbitBrowserMode ? { orbitBrowserMode: true } : {}),
              ...(orbitBrowserMode && orbitBrowserContext ? { orbitBrowserContext } : {}),
              persona: 'buddy',
              model: state.model,
              modelId: state.modelId,
            customModelId: state.customModelId,
              localDate: new Date().toISOString().slice(0, 10),
              timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
            })
          });
          let data = await response.json().catch(() => ({}));
          if (response.status === 202 && data.jobId) {
            activity?.update('در حال اجرای وظیفه', data.message || 'درخواست به‌صورت وظیفه پس‌زمینه در حال پردازش است');
            const deadline = Date.now() + 570000;
            while (Date.now() < deadline) {
              await new Promise(resolve => setTimeout(resolve, 3000));
              const jobResponse = await fetch(base + '/ai/jobs/' + encodeURIComponent(data.jobId), { headers: Auth.headers(), cache: 'no-store' });
              const job = await jobResponse.json().catch(() => ({}));
              if (!jobResponse.ok) throw new Error(job.message || 'وضعیت پاسخ دریافت نشد.');
              if (job.message || job.progress?.message) activity?.update(job.title || 'در حال انجام وظیفه', job.message || job.progress.message);
              if (job.status === 'failed') throw new Error(job.error || 'پردازش درخواست ناموفق بود.');
              if (job.status === 'completed' && job.result) { activity?.finish('وظیفه تکمیل شد'); data = job.result; break; }
            }
          }
          if (!response.ok && response.status !== 202) throw new Error(data.message || 'ارسال پیام به REPLIK ناموفق بود.');
          if (typeof data.reply !== 'string' || !data.reply.trim()) throw new Error('پاسخ معتبری از سرور دریافت نشد.');
          if (!silentVoice) {
            replikConversationId = data.conversationId || replikConversationId;
            if (replikConversationId) persistLastConversation(replikConversationId);
            state.messages.push({ role: 'assistant', text: data.reply });
            activity?.finish('پاسخ آماده شد');
            renderReplikMessage('assistant', data.reply, { prompt, attachments });
            if (data.orbitActionProposal) renderOrbitActionProposal(data.orbitActionProposal);
            await loadReplikHistory();
            composerInput.focus();
          } else {
            activity?.finish('پاسخ آماده شد');
            if (data.orbitActionProposal) renderOrbitActionProposal(data.orbitActionProposal);
            window.REPLIK_ORBIT_HUD?.('پاسخ آماده است.');
          }
          speakOrbitReply(data.reply);
        } catch (error) {
          activity?.fail('پردازش ناموفق بود');
          if (!silentVoice) {
            showToast(error.message || 'ارتباط با سرویس چت برقرار نشد.');
            state.messages.pop();
          } else {
            window.REPLIK_ORBIT_HUD?.('اجرای فرمان صوتی ناموفق بود.');
            console.warn('ORBIT voice command failed:', error);
          }
        } finally {
          replikBusy = false;
          el('sendBtn').disabled = false;
          if (!silentVoice) {
            syncComposerPrimaryAction();
            composerInput.focus();
          }
        }
      }

      el('sendBtn').addEventListener('click', handleComposerPrimaryAction);
      composerInput.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendMessage();
        }
      });

      // Load real REPLIK conversation history after the authenticated desktop page is ready.\n      setTimeout(loadReplikHistory, 0);\n\n      // The same composer button sends text or starts/stops the authenticated Gemini Live call.
      async function handleComposerPrimaryAction() {
        if (composerInput.value.trim() || state.attachments.length) {
          if (orbitLiveCallActive) {
            setOrbitInlineStatus('برای ارسال پیام، ابتدا تماس صوتی را پایان بده.', 'ready');
            return;
          }
          await sendMessage();
          syncComposerPrimaryAction();
          return;
        }
        if (orbitLiveCallActive) {
          await stopOrbitLiveCall();
          syncComposerPrimaryAction();
          return;
        }
        if (replikBusy) {
          setOrbitInlineStatus('ابتدا صبر کن پاسخ فعلی کامل شود.', 'ready');
          return;
        }
        const consent = state.settings.language === 'Persian'
          ? 'اجازه می‌دهی میکروفون برای تماس صوتی زنده Gemini فعال شود؟ صدایت مستقیماً به Gemini Live می‌رود و فقط در صورت روشن‌کردن اشتراک صفحه، تصویر نمایشگر هم ارسال می‌شود. هر زمان می‌توانی تماس را متوقف کنی.'
          : 'Allow microphone access for a Gemini Live call? Audio is streamed directly to Gemini Live. Your screen is only shared when you explicitly turn on screen sharing. You can stop the call at any time.';
        if (!window.confirm(consent)) return;
        sendBtn.disabled = true;
        try {
          await startOrbitWakeListening();
        } catch (error) {
          setOrbitInlineStatus('شروع تماس صوتی Gemini ناموفق بود', 'error');
          console.warn('ORBIT Gemini Live start failed:', error);
        } finally {
          sendBtn.disabled = false;
          syncComposerPrimaryAction();
        }
      }

      // Search Command Palette (Chats, Files, Settings Tabs, Projects, Commands)
      let searchActiveIdx = 0;
      let currentSearchItems = [];

      function selectProject(proj) {
        state.selectedProject = proj;
        el('projectBar').hidden = !proj;
        el('chooseProjectLabel').textContent = proj || 'Choose project';
        el('chooseProjectBtn').classList.toggle('selected', Boolean(proj));
        el('activeProjectPill').hidden = !proj;
        el('activeProjectPillName').textContent = proj;
        el('sidebarProjectsList').textContent = proj || 'No projects';
        showToast(proj ? 'Project selected: ' + proj : 'Project cleared');
      }

      function startNewChat() {
        replikConversationId = null;
        persistLastConversation(null);
        orbitBrowserContext = "";
        state.messages = [];
        chatThread.innerHTML = '';
        closeArtifactPanel();
        switchView('chat');
      }

      function highlightSearchItem() {
        searchResults.querySelectorAll('[data-sr]').forEach((btn, i) => {
          btn.style.background = i === searchActiveIdx ? 'rgba(255, 255, 255, 0.08)' : '';
        });
      }

      function renderSearchResults(q) {
        const query = (q || '').toLowerCase().trim();
        const commands = [
          { label: 'New chat', sub: '⌘N', run: startNewChat },
          { label: 'Toggle ORBIT Live Mode', sub: '⌃Space', run: () => toggleORBIT() },
          { label: 'Toggle Plan mode', sub: '⇧Tab', run: togglePlanMode },
          { label: 'Toggle Sidebar', sub: '⌘B', run: toggleSidebar },
          { label: 'Open Settings', sub: '⌘,', run: () => openSettingsTab('general') },
          { label: 'Settings: General & Theme', sub: 'Settings', run: () => openSettingsTab('general') },
          { label: 'Settings: Personalization (AGENTS.md)', sub: 'Settings', run: () => openSettingsTab('personalization') },
          { label: 'Settings: Local Environments', sub: 'Settings', run: () => openSettingsTab('environments') },
          { label: 'Settings: Models & Reasoning', sub: 'Settings', run: () => openSettingsTab('models') },
          { label: 'Settings: Approval & Sandbox', sub: 'Settings', run: () => openSettingsTab('approval') },
          { label: 'Settings: Plugins & Connectors', sub: 'Settings', run: () => openSettingsTab('connectors') },
          { label: 'Settings: Data & Account', sub: 'Settings', run: () => openSettingsTab('account') },
          { label: 'Pull requests', sub: 'View', run: () => switchView('prs') },
          { label: 'Scheduled tasks', sub: 'View', run: () => switchView('scheduled') },
          { label: 'Plugins & Integrations', sub: 'View', run: () => switchView('plugins') },
          { label: 'Explore templates', sub: 'View', run: () => switchView('explore') },
          { label: 'Project: replic-ai-web', sub: 'Project', run: () => selectProject('replic-ai-web') },
          { label: 'Project: luno-assistant', sub: 'Project', run: () => selectProject('luno-assistant') }
        ];
        const fileItems = Array.from(fileRegistry.values()).map((f) => ({
          label: f.icon + ' ' + f.name,
          sub: f.badge || 'File',
          run: () => openArtifactPanel(f.id)
        }));
        const recents = state.recents.map((r) => ({ label: r, sub: 'Recent', run: () => switchView('chat') }));
        currentSearchItems = [...recents, ...fileItems, ...commands].filter(
          (item) => !query || item.label.toLowerCase().includes(query) || item.sub.toLowerCase().includes(query)
        );
        searchActiveIdx = 0;

        searchResults.innerHTML = currentSearchItems.length
          ? currentSearchItems.map((item, idx) =>
              '<button class="popover-item" type="button" data-sr="' + idx + '">' +
                '<span>' + item.label.replace(/</g, '&lt;') + '</span>' +
                '<span class="popover-item-sub">' + item.sub + '</span>' +
              '</button>'
            ).join('')
          : '<div class="empty-muted" style="padding:12px;">No matching commands, files, or chats</div>';

        searchResults.querySelectorAll('[data-sr]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const idx = Number(btn.getAttribute('data-sr'));
            searchModal.hidden = true;
            if (currentSearchItems[idx]) currentSearchItems[idx].run();
          });
        });
        highlightSearchItem();
      }

      function openSearch() {
        closeAllDropdowns();
        searchModal.hidden = false;
        searchPaletteInput.value = '';
        renderSearchResults('');
        setTimeout(() => searchPaletteInput.focus(), 20);
      }

      el('searchBtn').addEventListener('click', openSearch);
      searchPaletteInput.addEventListener('input', () => renderSearchResults(searchPaletteInput.value));
      searchPaletteInput.addEventListener('keydown', (e) => {
        if (!currentSearchItems.length) return;
        if (e.key === 'ArrowDown') {
          e.preventDefault();
          searchActiveIdx = (searchActiveIdx + 1) % currentSearchItems.length;
          highlightSearchItem();
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          searchActiveIdx = (searchActiveIdx - 1 + currentSearchItems.length) % currentSearchItems.length;
          highlightSearchItem();
        } else if (e.key === 'Enter') {
          e.preventDefault();
          const chosen = currentSearchItems[searchActiveIdx];
          searchModal.hidden = true;
          if (chosen) chosen.run();
        }
      });
      searchModal.addEventListener('click', (e) => {
        if (e.target === searchModal) searchModal.hidden = true;
      });

      // Preferences Persistence & Language Application
      const PREFS_KEY = 'replik_workspace_prefs_v2';
      function savePrefs() {
        try {
          localStorage.setItem(PREFS_KEY, JSON.stringify({
            model: state.model,
            modelId: state.modelId,
            modelLabel: state.modelLabel,
            effort: state.effort,
            approval: state.approval,
            settings: state.settings
          }));
        } catch (_) {}
      }

      function applyLanguage(lang) {
        state.settings.language = lang === 'Persian' ? 'Persian' : 'English';
        const isFa = state.settings.language === 'Persian';
        document.documentElement.lang = isFa ? 'fa' : 'en';
        // Keep the main chat layout stable; apply RTL to the settings dialog only.
        if (settingsModal) settingsModal.dir = isFa ? 'rtl' : 'ltr';
        const heroHeading = document.querySelector('.hero-heading');
        if (heroHeading) heroHeading.textContent = isFa ? 'امروز چه چیزی بسازیم؟' : 'What should we build?';
        composerInput.placeholder = isFa ? 'هر دستوری بنویسید...' : 'Do anything';
        const translations = {
          'Settings':'تنظیمات','General':'عمومی','Appearance':'ظاهر','Personalization':'شخصی‌سازی',
          'Local Environments':'محیط‌های محلی','Models & Reasoning':'مدل‌ها و استدلال',
          'Approval & Sandbox':'تأیید و محیط ایزوله','Plugins & Connectors':'افزونه‌ها و اتصال‌ها',
          'Data & Account':'داده‌ها و حساب','Version & Updates':'نسخه و به‌روزرسانی','Language':'زبان',
          'REPLIK Desktop':'نسخه دسکتاپ REPLIK',
          'Check for signed releases and install updates without removing the application.':'نسخه‌های امضاشده را بررسی و بدون حذف برنامه نصب کن.',
          'Current version':'نسخه فعلی',
          'The version installed on this computer.':'نسخه نصب‌شده روی این رایانه.',
          'Automatically check for updates':'بررسی خودکار به‌روزرسانی‌ها',
          'Check for a new version when the app starts. Installation always requires your action.':'هنگام اجرای برنامه نسخه جدید را بررسی کن؛ نصب همیشه با اقدام خودت انجام می‌شود.',
          'Update status':'وضعیت به‌روزرسانی',
          'Not checked yet.':'هنوز بررسی نشده است.',
          'Check for updates':'بررسی نسخه جدید',
          'Download and install':'دریافت و نصب',
          'A new signed version is ready to install.':'نسخه امضاشده جدید آماده نصب است.',
          'You are using the latest available version.':'از آخرین نسخه موجود استفاده می‌کنی.',
          "Updates are verified with the app's signing key before installation. The app will restart to complete an update.":'پیش از نصب، امضای به‌روزرسانی بررسی می‌شود. برای تکمیل نصب، برنامه دوباره راه‌اندازی خواهد شد.',
          'Workspace display language':'زبان نمایش محیط کار',
          'ORBIT Live Screen Vision':'نمای زنده صفحه ORBIT',
          'Show live screen-watching indicator in ORBIT HUD':'نمایش وضعیت مشاهده صفحه در پنل ORBIT',
          'Sound effects':'افکت‌های صوتی','Play subtle audio cues on task completion':'پخش صدای کوتاه پس از پایان کار',
          'Voice replies':'پاسخ صوتی','Let ORBIT read its replies aloud while voice activation is running':'هنگام فعال بودن شنود، پاسخ‌های ORBIT با صدا خوانده شوند',
          'ORBIT voice activation':'گفتگوی زنده Gemini برای ORBIT',
          'Click once to request microphone access. While enabled, ORBIT listens for “ORBIT” or «اوربیت» and then waits for your command.':'با یک‌بار کلیک تماس صوتی زنده Gemini شروع می‌شود؛ صدا مستقیم و پیوسته پردازش می‌شود و پاسخ را با صدا می‌شنوی.',
          'Enable microphone and listening':'شروع گفتگوی زنده Gemini',
          'Stop microphone listening':'پایان تماس زنده Gemini',
          'Microphone is off':'تماس زنده خاموش است',
          'Microphone active · waiting for “ORBIT”':'تماس زنده فعال است · آماده شنیدن',
          'While listening is on, short audio segments are sent to the authenticated transcription service to detect the wake word. The microphone stays active until you stop it or close the app. You can revoke access at any time with the stop button or Emergency stop.':'در تماس زنده، صدا از مسیر Gemini Live پردازش می‌شود و از تبدیل قطعه‌ای صدا به متن استفاده نمی‌شود. با روشن‌کردن اشتراک صفحه ORBIT، تصویر نمایشگر هم در همان تماس ارسال می‌شود. هر زمان می‌توانی تماس را متوقف کنی.',
          'ORBIT Desktop Control':'کنترل دسکتاپ ORBIT',
          'Start a session, then separately allow app launching, browser inspection and text entry, mouse control, or screen preview. All permissions start disabled.':'۱) نشست را شروع کن. ۲) مجوز موس را فعال کن. ۳) نمایشگر کامل را به اشتراک بگذار. همه مجوزها در آغاز خاموش هستند.',
          'Start session':'شروع نشست','Enable app launching':'فعال‌سازی اجرای برنامه‌ها',
          'Revoke app launching':'لغو مجوز اجرای برنامه‌ها',
          'Enable browser control':'فعال‌سازی کنترل مرورگر','Revoke browser control':'لغو مجوز کنترل مرورگر',
          'Enable mouse control':'فعال‌سازی کنترل موس','Revoke mouse control':'لغو مجوز کنترل موس',
          'Emergency stop':'توقف اضطراری','Refresh status':'به‌روزرسانی وضعیت',
          'Share screen preview':'اشتراک‌گذاری صفحه','Share full monitor':'اشتراک‌گذاری نمایشگر کامل','Stop screen preview':'توقف اشتراک صفحه',
          'Test mouse movement':'آزمایش حرکت موس',
          'After pressing, release the mouse and keyboard for about two seconds so ORBIT can take control.':'پس از فشردن، حدود دو ثانیه موس و صفحه‌کلید را رها کن تا ORBIT کنترل را به دست بگیرد.',
          'Screen preview off':'پیش‌نمایش صفحه خاموش است',
          'Screen preview active · one frame per sent message':'پیش‌نمایش فعال است · یک تصویر ثابت به هر پیام پیوست می‌شود',
          'Session inactive':'نشست غیرفعال است','Desktop runtime unavailable':'نسخه دسکتاپ در دسترس نیست',
          'Connection error':'خطا در اتصال','Mouse control: user':'کنترل موس: در اختیار شما',
          'Mouse control: ORBIT':'کنترل موس: در اختیار ORBIT',
          'Session active · mouse permission off':'نشست فعال · مجوز موس خاموش است',
          'Mouse control remains off until you enable it here.':'کنترل موس تا زمان فعال‌سازی از این بخش خاموش می‌ماند.',
          'With your permission, one still frame is attached to each chat message sent while preview is active. No continuous video or audio is uploaded. Stop sharing here or use Emergency stop.':'با اجازه تو، هنگام فعال بودن پیش‌نمایش فقط یک تصویر ثابت به هر پیام چت پیوست می‌شود. ویدئو یا صدای پیوسته بارگذاری نمی‌شود. اشتراک‌گذاری را از همین‌جا یا با توقف اضطراری قطع کن.',
          'Color Mode':'حالت رنگ','Switch between Dark and Light workspace appearance':'تغییر بین ظاهر تیره و روشن محیط کار',
          'Automatically check for updates':'بررسی خودکار به‌روزرسانی‌ها',
          'Keep REPLIK desktop and CLI up to date':'نسخه دسکتاپ REPLIK و ابزار خط فرمان را به‌روز نگه دار'
        };
        const reverseTranslations = Object.fromEntries(Object.entries(translations).map(([english, persian]) => [persian, english]));
        const translateSettings = () => {
          const persian = state.settings.language === 'Persian';
          document.querySelectorAll('.settings-nav-title, .settings-tab-btn span, #settingsBody .setting-label, #settingsBody .setting-desc, #settingsBody button, #settingsBody .status-chip, #settingsModalTitle').forEach(node => {
            const current = (node.textContent || '').trim();
            const next = persian ? translations[current] : reverseTranslations[current];
            if (next) node.textContent = next;
          });
          const titles = {
            general:'عمومی', appearance:'ظاهر', personalization:'شخصی‌سازی',
            environments:'محیط‌های محلی', models:'مدل‌ها و استدلال',
            approval:'تأیید و محیط ایزوله', connectors:'افزونه‌ها و اتصال‌ها', account:'داده‌ها و حساب', updates:'نسخه و به‌روزرسانی'
          };
          const englishTitles = {
            general:'General', appearance:'Appearance', personalization:'Personalization',
            environments:'Local Environments', models:'Models & Reasoning',
            approval:'Approval & Sandbox', connectors:'Plugins & Connectors', account:'Data & Account', updates:'Version & Updates'
          };
          if (settingsModalTitle) settingsModalTitle.textContent = persian ? (titles[state.settingsTab] || 'تنظیمات') : (englishTitles[state.settingsTab] || 'Settings');
        };
        translateSettings();
        if (window.MutationObserver && settingsBody && !window.__replikOrbitLanguageObserver) {
          window.__replikOrbitLanguageObserver = new MutationObserver(translateSettings);
          window.__replikOrbitLanguageObserver.observe(settingsBody, { childList: true, subtree: true, characterData: true });
        }
        let hud = document.getElementById('replikOrbitHud');
        let hudMessageTimer = null;
        let hudFadeTimer = null;
        if (!hud) {
          hud = document.createElement('div');
          hud.id = 'replikOrbitHud';
          hud.setAttribute('role', 'status');
          hud.setAttribute('aria-live', 'polite');
          hud.style.cssText = 'position:fixed;z-index:99999;top:14px;right:16px;left:auto;transform:none;display:none;align-items:center;max-width:min(420px,calc(100vw - 32px));padding:9px 14px;border:1px solid rgba(148,163,184,.28);border-radius:14px;background:rgba(20,23,30,.94);color:#f8fafc;box-shadow:0 8px 26px rgba(0,0,0,.22);font:500 12px/1.5 Inter, sans-serif;pointer-events:none;backdrop-filter:blur(10px);opacity:0;transition:opacity .18s ease';
          hud.innerHTML = '<span id="replikOrbitHudText"></span>';
          document.body.appendChild(hud);
        }
        if (!document.getElementById('replik-orbit-hud-theme')) {
          const hudTheme = document.createElement('style');
          hudTheme.id = 'replik-orbit-hud-theme';
          hudTheme.textContent = 'html.light #replikOrbitHud{background:rgba(255,255,255,.97)!important;color:#111827!important;border-color:rgba(15,23,42,.14)!important;box-shadow:0 10px 28px rgba(15,23,42,.16)!important}html.dark #replikOrbitHud{background:rgba(20,23,30,.96)!important;color:#f8fafc!important;border-color:rgba(148,163,184,.28)!important}@media(max-width:620px){#replikOrbitHud{right:12px!important;max-width:calc(100vw - 24px)!important}}';
          document.head.appendChild(hudTheme);
        }
        window.REPLIK_ORBIT_HUD = (message, visible = true, durationMs = 3200) => {
          clearTimeout(hudMessageTimer);
          clearTimeout(hudFadeTimer);
          const textNode = document.getElementById('replikOrbitHudText');
          if (textNode) textNode.textContent = String(message || '');
          if (!visible || !String(message || '').trim()) {
            hud.style.opacity = '0';
            hudFadeTimer = setTimeout(() => { hud.style.display = 'none'; }, 200);
            return;
          }
          hud.style.display = 'flex';
          requestAnimationFrame(() => { hud.style.opacity = '1'; });
          const duration = Number.isFinite(Number(durationMs))
            ? Math.min(8000, Math.max(800, Number(durationMs)))
            : 3200;
          hudMessageTimer = setTimeout(() => {
            hud.style.opacity = '0';
            hudFadeTimer = setTimeout(() => { hud.style.display = 'none'; }, 200);
          }, duration);
        };
        window.REPLIK_ORBIT_HUD(isFa
          ? (orbitWakeActive ? 'میکروفون فعال است؛ بگو «اوربیت».' : 'ORBIT آماده است؛ برای فعال‌کردن میکروفون از تنظیمات استفاده کن.')
          : (orbitWakeActive ? 'Microphone active. Say “ORBIT”.' : 'ORBIT is ready. Enable microphone access from Settings.'));
      }

      function loadPrefs() {
        try {
          const raw = localStorage.getItem(PREFS_KEY);
          if (!raw) return;
          const parsed = JSON.parse(raw);
          const savedProvider = modelCatalog[parsed.model] ? parsed.model : 'gemini';
          state.model = savedProvider;
          state.customModelId = typeof parsed.customModelId === 'string' && parsed.customModelId.trim() ? parsed.customModelId.trim().slice(0, 160) : modelCatalog.custom.id;
          state.modelId = savedProvider === 'custom' ? state.customModelId : modelCatalog[savedProvider].id;
          state.modelLabel = modelCatalog[savedProvider].label;
          state.effort = modelCatalog[savedProvider].provider;
          el('modelName').textContent = state.modelLabel;
          el('modelEffort').textContent = state.effort;
          if (parsed.approval) {
            state.approval = parsed.approval;
            el('approvalLabel').textContent = state.approval;
          }
          if (parsed.settings) {
            Object.assign(state.settings, parsed.settings);
            if (parsed.settings.connectors) {
              Object.assign(state.settings.connectors, parsed.settings.connectors);
            }
          }
          applyColorMode(state.settings.colorMode || 'Dark');
          applyTheme(state.settings.theme);
          applyLanguage(state.settings.language);
        } catch (_) {}
      }
      loadPrefs();
      applyLanguage(state.settings.language);

      // REPLIK REPLIK 8-Tab Settings Modal
      const tabTitles = {
        general: 'General',
        appearance: 'Appearance',
        personalization: 'Personalization',
        environments: 'Local Environments',
        models: 'Models & Reasoning',
        approval: 'Approval & Sandbox',
        connectors: 'Plugins & Connectors',
        account: 'Data & Account',
        updates: 'Version & Updates'
      };

      function renderSettingsBody() {
        if (!settingsModal || !settingsBody || !settingsModalTitle) return;
        const tab = state.settingsTab;
        settingsModalTitle.textContent = tabTitles[tab];
        const s = state.settings;

        if (tab === 'general') {
          settingsBody.innerHTML = `
            <div class="setting-row">
              <div><div class="setting-label">Language</div><div class="setting-desc">Workspace display language</div></div>
              <select class="setting-select" id="modalLangSelect">
                <option ${s.language === 'English' ? 'selected' : ''}>English</option>
                <option ${s.language === 'Persian' ? 'selected' : ''}>Persian</option>
              </select>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">ORBIT Live Screen Vision</div><div class="setting-desc">Show live screen-watching indicator in ORBIT HUD</div></div>
              <button class="toggle-switch ${s.skydiveVision ? 'on' : ''}" type="button" data-toggle="skydiveVision"><span class="toggle-knob"></span></button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Sound effects</div><div class="setting-desc">Play subtle audio cues on task completion</div></div>
              <button class="toggle-switch ${s.soundEffects ? 'on' : ''}" type="button" data-toggle="soundEffects"><span class="toggle-knob"></span></button>
            </div>
<div class="setting-row">
              <div><div class="setting-label">Voice replies</div><div class="setting-desc">Let ORBIT read its replies aloud while voice activation is running</div></div>
              <button class="toggle-switch ${s.voiceReplies ? 'on' : ''}" type="button" data-toggle="voiceReplies"><span class="toggle-knob"></span></button>
            </div>
            <section class="orbit-settings-card">
              <div>
                <div class="setting-label">Gemini API key</div>
                <div class="setting-desc">Saved only in Windows Credential Manager. The permanent key never enters the web UI or REPLIK server.</div>
              </div>
              <div class="orbit-settings-inline">
                <span class="status-chip" id="orbitGeminiKeyStatus" role="status">Checking secure key storage…</span>
                <button class="connector-btn" type="button" id="orbitGeminiKeyBtn">Set / change key</button>
                <button class="connector-btn" type="button" id="orbitGeminiRemoveKeyBtn">Remove key</button>
              </div>
            </section>
            <section id="orbitVoicePanel" class="orbit-settings-card">
              <div>
                <div class="setting-label">Gemini Live voice call</div>
                <div class="setting-desc">Start a direct, full-duplex Gemini Live conversation. ORBIT can also send the selected screen preview to the same live session.</div>
              </div>
              <div class="orbit-settings-inline">
                <button class="connector-btn" type="button" id="orbitVoiceWakeBtn">Start Gemini Live voice</button>
                <span class="status-chip" id="orbitVoiceStatus" role="status">Live voice is off</span>
              </div>
              <div class="setting-desc">The microphone streams directly to Gemini Live; no chunked speech-to-text request is used. Start “Share full monitor” to include live screen frames in the same call. Stop the call or use Emergency stop to revoke microphone access.</div>
            </section>
            <section class="orbit-settings-card">
              <div>
                <div class="setting-label">ORBIT Desktop Control</div>
                <div class="setting-desc">Start a session, then separately allow app launching, browser inspection and text entry, mouse control, or screen preview. All permissions start disabled.</div>
              </div>
              <div class="orbit-settings-inline">
                <span id="orbitSessionStatus" class="status-chip" role="status">Checking desktop connection…</span>
                <button class="connector-btn" type="button" id="orbitRefreshBtn">Refresh status</button>
              </div>
              <div class="orbit-settings-actions">
                <button class="connector-btn" type="button" id="orbitStartBtn">Start session</button>
                <button class="connector-btn" type="button" id="orbitAppControlBtn" disabled>Enable app launching</button>
                <button class="connector-btn" type="button" id="orbitBrowserControlBtn" disabled>Enable browser control</button>
                <button class="connector-btn" type="button" id="orbitPointerBtn" disabled>Enable mouse control</button>
                <button class="connector-btn" type="button" id="orbitStopBtn" disabled>Emergency stop</button>
              </div>
              <div class="orbit-settings-inline">
                <button class="connector-btn" type="button" id="orbitScreenPreviewBtn">Share full monitor</button>
                <span id="orbitScreenPreviewStatus" class="setting-desc" role="status">Screen preview off</span>
              </div>
              <video id="orbitScreenPreviewVideo" class="orbit-screen-preview" muted autoplay playsinline hidden></video>
              <div class="orbit-settings-inline">
                <button class="connector-btn" type="button" id="orbitTestPointerBtn" disabled>Test mouse movement</button>
                <span class="setting-desc">After pressing, release the mouse and keyboard for about two seconds so ORBIT can take control.</span>
              </div>
              <div class="setting-desc">With your permission, one still frame is attached to each chat message sent while preview is active. No continuous video or audio is uploaded. Stop sharing here or use Emergency stop.</div>
              <div id="orbitControlMessage" class="setting-desc" role="status" aria-live="polite">Mouse control remains off until you enable it here.</div>
            </section>`;
        } else if (tab === 'appearance') {
          settingsBody.innerHTML = `
            <div class="setting-row" style="flex-direction:column;align-items:stretch;">
              <div>
                <div class="setting-label">Color Mode</div>
                <div class="setting-desc">Switch between Dark and Light workspace appearance</div>
              </div>
              <div class="color-mode-grid">
                <button class="color-mode-card ${s.colorMode !== 'Light' ? 'active' : ''}" type="button" data-color-mode="Dark">
                  <span class="color-mode-preview is-dark" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path></svg>
                  </span>
                  <span class="color-mode-meta">
                    <span class="color-mode-title">Dark</span>
                    <span class="color-mode-sub">Charcoal studio surface</span>
                  </span>
                </button>
                <button class="color-mode-card ${s.colorMode === 'Light' ? 'active' : ''}" type="button" data-color-mode="Light">
                  <span class="color-mode-preview is-light" aria-hidden="true">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"></circle><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"></path></svg>
                  </span>
                  <span class="color-mode-meta">
                    <span class="color-mode-title">Light</span>
                    <span class="color-mode-sub">Crisp daylight canvas</span>
                  </span>
                </button>
              </div>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Accent &amp; Palette</div><div class="setting-desc">Curated studio accent &amp; subtle glow</div></div>
              <div class="theme-swatches">
                <button class="theme-swatch-btn ${s.theme === 'Midnight' ? 'active' : ''}" type="button" data-theme-pick="Midnight"><span class="swatch-dot" style="background:#3b82f6"></span>Midnight</button>
                <button class="theme-swatch-btn ${s.theme === 'Nordic' ? 'active' : ''}" type="button" data-theme-pick="Nordic"><span class="swatch-dot" style="background:#38bdf8"></span>Nordic</button>
                <button class="theme-swatch-btn ${s.theme === 'Emerald' ? 'active' : ''}" type="button" data-theme-pick="Emerald"><span class="swatch-dot" style="background:#10b981"></span>Emerald</button>
                <button class="theme-swatch-btn ${s.theme === 'Amethyst' ? 'active' : ''}" type="button" data-theme-pick="Amethyst"><span class="swatch-dot" style="background:#8b5cf6"></span>Amethyst</button>
              </div>
            </div>`;
        } else if (tab === 'personalization') {
          settingsBody.innerHTML = `
            <div class="setting-row" style="flex-direction:column;align-items:stretch;">
              <div>
                <div class="setting-label">Custom Instructions (AGENTS.md)</div>
                <div class="setting-desc">Global rules REPLIK follows across all projects and chats</div>
              </div>
              <textarea id="customInstInput" class="setting-textarea">${s.customInstructions}</textarea>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Memory & History</div><div class="setting-desc">Remember project conventions across sessions</div></div>
              <button class="toggle-switch ${s.memoryEnabled ? 'on' : ''}" type="button" data-toggle="memoryEnabled"><span class="toggle-knob"></span></button>
            </div>`;
          el('customInstInput')?.addEventListener('input', (e) => {
            s.customInstructions = e.target.value;
            savePrefs();
          });
        } else if (tab === 'environments') {
          settingsBody.innerHTML = `
            <div class="setting-row" style="flex-direction:column;align-items:stretch;">
              <div>
                <div class="setting-label">Worktree Setup Script</div>
                <div class="setting-desc">Command executed when spinning up an isolated local environment</div>
              </div>
              <textarea id="setupScriptInput" class="setting-textarea" style="font-family:var(--font-mono);min-height:54px;">${s.setupScript}</textarea>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Auto-clean completed worktrees</div><div class="setting-desc">Remove temporary Git worktrees after merging or closing</div></div>
              <button class="toggle-switch ${s.autoCleanWorktrees ? 'on' : ''}" type="button" data-toggle="autoCleanWorktrees"><span class="toggle-knob"></span></button>
            </div>`;
          el('setupScriptInput')?.addEventListener('input', (e) => {
            s.setupScript = e.target.value;
            savePrefs();
          });
        } else if (tab === 'models') {
          settingsBody.innerHTML = `
            <div class="setting-row">
              <div><div class="setting-label">Default AI provider</div><div class="setting-desc">The selected provider and model ID are sent to the REPLIK AI service.</div></div>
              <select class="setting-select" id="modalModelSelect">
                <option value="gemini" ${state.model === 'gemini' ? 'selected' : ''}>Google Gemini · 3.8 Flash</option>
                <option value="groq" ${state.model === 'groq' ? 'selected' : ''}>Groq · GPT-OSS 120B</option>
                <option value="openrouter" ${state.model === 'openrouter' ? 'selected' : ''}>OpenRouter · Nemotron 3 Ultra</option>
                <option value="cloudflare" ${state.model === 'cloudflare' ? 'selected' : ''}>Cloudflare · GLM 4.7 Flash</option>
                <option value="huggingface" ${state.model === 'huggingface' ? 'selected' : ''}>Hugging Face · Llama 3.3 70B</option>
                <option value="custom" ${state.model === 'custom' ? 'selected' : ''}>Custom / Self-hosted API</option>
                <option value="coarena" ${state.model === 'coarena' ? 'selected' : ''}>CoArena · Gemini 3.8 Flash</option>
              </select>
            </div>
            <div class="setting-row" style="flex-direction:column;align-items:stretch;">
              <div><div class="setting-label">Custom model ID</div><div class="setting-desc">نام دقیق مدل روی سرور سازگار با OpenAI API؛ آدرس و کلید دسترسی فقط در تنظیمات سرور قرار می‌گیرند.</div></div>
              <input class="setting-select" id="customModelIdInput" type="text" maxlength="160" value="${state.customModelId.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')}" placeholder="مثلاً Qwen3-235B-A22B-Instruct" />
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Provider availability</div><div class="setting-desc">Test the server-configured API and the selected model ID. API credentials stay private on the backend.</div></div>
              <button class="status-chip" id="testCustomModelBtn" type="button" style="cursor:pointer;">Test connection</button>
            </div>`;
        } else if (tab === 'approval') {
          settingsBody.innerHTML = `
            <div class="setting-row">
              <div><div class="setting-label">Default Approval Policy</div><div class="setting-desc">When REPLIK should ask before running shell commands</div></div>
              <select class="setting-select" id="modalApprovalSelect">
                <option ${state.approval === 'Ask for approval' ? 'selected' : ''}>Ask for approval</option>
                <option ${state.approval === 'Auto-approve edits' ? 'selected' : ''}>Auto-approve edits</option>
                <option ${state.approval === 'Full Auto' ? 'selected' : ''}>Full Auto</option>
              </select>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Allow network in sandbox</div><div class="setting-desc">Permit outbound package installs during execution</div></div>
              <button class="toggle-switch ${s.sandboxNetwork ? 'on' : ''}" type="button" data-toggle="sandboxNetwork"><span class="toggle-knob"></span></button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Confirm destructive shell commands</div><div class="setting-desc">Require confirmation for rm, reset, or force push</div></div>
              <button class="toggle-switch ${s.shellConfirm ? 'on' : ''}" type="button" data-toggle="shellConfirm"><span class="toggle-knob"></span></button>
            </div>`;
        } else if (tab === 'connectors') {
          settingsBody.innerHTML = `
            <div class="setting-row">
              <div><div class="setting-label">REPLIK Security Plugin</div><div class="setting-desc">Read-only vulnerability scanner & remediation</div></div>
              <button class="connector-btn ${s.connectors.codexSecurity ? 'connected' : ''}" type="button" data-conn="codexSecurity">${s.connectors.codexSecurity ? 'Enabled' : 'Enable'}</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">GitHub</div><div class="setting-desc">Repositories, pull requests, and @codex review</div></div>
              <button class="connector-btn ${s.connectors.github ? 'connected' : ''}" type="button" data-conn="github">${s.connectors.github ? 'Connected' : 'Connect'}</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Linear</div><div class="setting-desc">Issues, cycles, and sprint tracking</div></div>
              <button class="connector-btn ${s.connectors.linear ? 'connected' : ''}" type="button" data-conn="linear">${s.connectors.linear ? 'Connected' : 'Connect'}</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Google Drive</div><div class="setting-desc">Docs, plans, and architecture specs</div></div>
              <button class="connector-btn ${s.connectors.drive ? 'connected' : ''}" type="button" data-conn="drive">${s.connectors.drive ? 'Connected' : 'Connect'}</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">MCP Servers</div><div class="setting-desc">Connect custom Model Context Protocol tools</div></div>
              <button class="connector-btn ${s.connectors.mcp ? 'connected' : ''}" type="button" data-conn="mcp">${s.connectors.mcp ? 'Configured' : 'Configure'}</button>
            </div>`;

        } else if (tab === 'updates') {
          settingsBody.innerHTML = `
            <section class="orbit-settings-card">
              <div class="setting-label">REPLIK Desktop</div>
              <div class="setting-desc">Check for signed releases and install updates without removing the application.</div>
              <div class="setting-row">
                <div><div class="setting-label">Current version</div><div class="setting-desc">The version installed on this computer.</div></div>
                <span class="status-chip" id="replikCurrentVersion">Loading…</span>
              </div>
              <div class="setting-row">
                <div><div class="setting-label">Automatically check for updates</div><div class="setting-desc">Check for a new version when the app starts. Installation always requires your action.</div></div>
                <button class="toggle-switch ${s.autoUpdate ? 'on' : ''}" type="button" data-toggle="autoUpdate" aria-label="Automatically check for updates"><span class="toggle-knob"></span></button>
              </div>
              <div class="setting-row">
                <div><div class="setting-label">Update status</div><div class="setting-desc" id="replikUpdateStatus" role="status">Not checked yet.</div></div>
              </div>
              <div class="orbit-settings-inline">
                <button class="connector-btn" type="button" id="replikCheckUpdatesBtn">Check for updates</button>
                <button class="connector-btn" type="button" id="replikInstallUpdateBtn" disabled hidden>Download and install</button>
              </div>
              <div class="setting-desc" id="replikUpdateNotes" aria-live="polite"></div>
            </section>
            <div class="setting-desc">Updates are verified with the app's signing key before installation. The app will restart to complete an update.</div>`;
          const updateApi = window.__TAURI__?.core;
          const currentVersion = el('replikCurrentVersion');
          const statusNode = el('replikUpdateStatus');
          const notesNode = el('replikUpdateNotes');
          const checkButton = el('replikCheckUpdatesBtn');
          const installButton = el('replikInstallUpdateBtn');
          let availableUpdate = null;
          const getVersion = async () => {
            if (!updateApi?.invoke) throw new Error('Desktop updater is unavailable in this runtime.');
            const version = await updateApi.invoke('get_app_version');
            if (currentVersion) currentVersion.textContent = 'v' + version;
          };
          const checkForUpdates = async () => {
            if (!updateApi?.invoke) throw new Error('Desktop updater is unavailable in this runtime.');
            checkButton.disabled = true;
            statusNode.textContent = state.settings.language === 'Persian' ? 'در حال بررسی نسخه‌های امضاشده…' : 'Checking for signed updates…';
            notesNode.textContent = '';
            installButton.hidden = true;
            installButton.disabled = true;
            try {
              availableUpdate = await updateApi.invoke('check_for_update');
              if (availableUpdate?.version) {
                statusNode.textContent = state.settings.language === 'Persian' ? 'نسخه ' + availableUpdate.version + ' آماده نصب است.' : 'Version ' + availableUpdate.version + ' is available.';
                notesNode.textContent = availableUpdate.notes || 'A new signed version is ready to install.';
                installButton.hidden = false;
                installButton.disabled = false;
              } else {
                statusNode.textContent = state.settings.language === 'Persian' ? 'از آخرین نسخه موجود استفاده می‌کنی.' : 'You are using the latest available version.';
              }
            } catch (error) {
              statusNode.textContent = 'Update check failed: ' + (error?.message || String(error));
            } finally {
              checkButton.disabled = false;
            }
          };
          checkButton?.addEventListener('click', checkForUpdates);
          installButton?.addEventListener('click', async () => {
            if (!availableUpdate || !updateApi?.invoke) return;
            installButton.disabled = true;
            checkButton.disabled = true;
            statusNode.textContent = state.settings.language === 'Persian' ? 'در حال دریافت و بررسی امضای به‌روزرسانی…' : 'Downloading and verifying the update…';
            try {
              await updateApi.invoke('install_update');
              statusNode.textContent = state.settings.language === 'Persian' ? 'به‌روزرسانی نصب شد؛ REPLIK در حال راه‌اندازی مجدد است…' : 'Update installed. REPLIK is restarting…';
            } catch (error) {
              statusNode.textContent = 'Installation failed: ' + (error?.message || String(error));
              installButton.disabled = false;
              checkButton.disabled = false;
            }
          });
          getVersion().catch(error => { if (currentVersion) currentVersion.textContent = 'Unavailable'; if (statusNode) statusNode.textContent = error?.message || String(error); });
          if (s.autoUpdate) checkForUpdates();
        } else if (tab === 'account') {
          settingsBody.innerHTML = `
            <div class="setting-row">
              <div><div class="setting-label">Account profile</div><div class="setting-desc" id="accountProfileStatus">Loading your profile…</div></div>
              <span class="status-chip" id="accountRoleBadge">Checking</span>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Name</div><div class="setting-desc" id="accountUserName">—</div></div>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Email</div><div class="setting-desc" id="accountUserEmail">—</div></div>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Plan management</div><div class="setting-desc" id="accountPlanStatus">Subscription and billing management are not connected to this workspace yet.</div></div>
              <span class="status-chip">Unavailable</span>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Refresh account</div><div class="setting-desc">Load the latest account details from REPLIK.</div></div>
              <button class="connector-btn" type="button" id="accountRefreshBtn">Refresh</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Clear recent chats</div><div class="setting-desc">Remove conversation history from sidebar</div></div>
              <button class="connector-btn" type="button" id="clearRecentsBtn">Clear</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Reset settings to defaults</div><div class="setting-desc">Restore default theme, model, and sandbox preferences</div></div>
              <button class="connector-btn" type="button" id="resetSettingsBtn">Reset</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Sign out</div><div class="setting-desc">Sign out of this REPLIK desktop session.</div></div>
              <button class="connector-btn" type="button" id="accountLogoutBtn">Sign out</button>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">ORBIT Shortcut</div><div class="setting-desc">Launch live voice + screen-vision HUD</div></div>
              <span class="popover-item-sub">⌃ Space</span>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Quick Search</div><div class="setting-desc">Open command palette</div></div>
              <span class="popover-item-sub">⌘ K</span>
            </div>
            <div class="setting-row">
              <div><div class="setting-label">Toggle Sidebar</div><div class="setting-desc">Collapse or expand navigation</div></div>
              <span class="popover-item-sub">⌘ B</span>
            </div>`;
          const loadAccountProfile = async () => {
            const status = el('accountProfileStatus');
            const name = el('accountUserName');
            const email = el('accountUserEmail');
            const role = el('accountRoleBadge');
            if (!status || !name || !email || !role) return;
            status.textContent = 'Loading your profile…';
            try {
              if (typeof Auth === 'undefined' || typeof Auth.me !== 'function') throw new Error('Account service is unavailable.');
              const user = await Auth.me();
              if (!user) throw new Error('No active sign-in was found. Sign in again to load your profile.');
              name.textContent = user.name || 'REPLIK user';
              email.textContent = user.email || 'No email on file';
              role.textContent = user.role || 'Account';
              status.textContent = user.isEmailVerified ? 'Account connected · email verified' : 'Account connected';
            } catch (error) {
              status.textContent = error?.message || 'Could not load the account profile.';
              role.textContent = 'Offline';
            }
          };
          el('accountRefreshBtn')?.addEventListener('click', loadAccountProfile);
          el('accountLogoutBtn')?.addEventListener('click', () => {
            if (typeof Auth !== 'undefined' && typeof Auth.logout === 'function') Auth.logout();
            else showToast('Sign-out is unavailable in this runtime.');
          });
          el('clearRecentsBtn')?.addEventListener('click', () => {
            state.recents = [];
            el('recentsList').innerHTML = '';
            showToast('Recent chats cleared');
          });
          el('resetSettingsBtn')?.addEventListener('click', () => {
            try { localStorage.removeItem(PREFS_KEY); } catch (_) {}
            applyColorMode('Dark');
            applyTheme('Midnight');
            applyLanguage('English');
            state.model = 'gemini';
            state.modelId = modelCatalog.gemini.id;
            state.modelLabel = modelCatalog.gemini.label;
            state.effort = modelCatalog.gemini.provider;
            state.approval = 'Ask for approval';
            el('modelName').textContent = state.modelLabel;
            el('modelEffort').textContent = state.effort;
            el('approvalLabel').textContent = state.approval;
            renderSettingsBody();
            showToast('Settings restored to defaults');
          });
          loadAccountProfile();
        } else {
          settingsBody.innerHTML = '<div class="setting-desc">Choose a settings section from the sidebar.</div>';
        }

        // ORBIT native controls are available only in the signed desktop runtime.
        const orbitApi = window.REPLIK_ORBIT;
        const orbitStatus = el('orbitSessionStatus');
        const orbitMessage = el('orbitControlMessage');
        const orbitStart = el('orbitStartBtn');
        const orbitPointer = el('orbitPointerBtn');
        const orbitAppControl = el('orbitAppControlBtn');
        const orbitBrowserControl = el('orbitBrowserControlBtn');
        const orbitStop = el('orbitStopBtn');
        const orbitRefresh = el('orbitRefreshBtn');
        const orbitScreenButton = el('orbitScreenPreviewBtn');
        const orbitScreenStatus = el('orbitScreenPreviewStatus');
        const orbitScreenVideo = el('orbitScreenPreviewVideo');
        const orbitTestPointerButton = el('orbitTestPointerBtn');
        if (orbitStatus && orbitMessage && orbitStart && orbitPointer && orbitAppControl && orbitBrowserControl && orbitStop && orbitRefresh) {
          const showOrbitError = (error) => {
            orbitMessage.textContent = error?.message || String(error || 'ORBIT action failed.');
          };
          const refreshOrbitStatus = async () => {
            if (!orbitApi) {
              orbitStatus.textContent = 'Desktop runtime unavailable';
              orbitMessage.textContent = 'Open this workspace in the REPLIK Windows desktop app to use native ORBIT controls.';
              orbitStart.disabled = true;
              orbitPointer.disabled = true;
              orbitAppControl.disabled = true;
              orbitBrowserControl.disabled = true;
              orbitStop.disabled = true;
              if (orbitTestPointerButton) orbitTestPointerButton.disabled = true;
              return;
            }
            try {
              const status = await orbitApi.getStatus();
              orbitStatus.textContent = !status.session_active
                ? 'Session inactive'
                : status.pointer_control
                  ? (status.pointer_owner === 'user' ? 'Mouse control: user' : 'Mouse control: ORBIT')
                  : 'Session active · mouse permission off';
              orbitStart.disabled = !!status.session_active;
              orbitPointer.disabled = !status.session_active;
              orbitAppControl.disabled = !status.session_active;
              orbitAppControl.textContent = status.app_control ? 'Revoke app launching' : 'Enable app launching';
              orbitBrowserControl.disabled = !status.session_active;
              orbitBrowserControl.textContent = status.browser_control ? 'Revoke browser control' : 'Enable browser control';
              orbitPointer.textContent = status.pointer_control ? 'Revoke mouse control' : 'Enable mouse control';
              orbitStop.disabled = !status.session_active && !status.enabled;
              if (orbitTestPointerButton) orbitTestPointerButton.disabled = !status.session_active || !status.pointer_control || !status.screen_preview || !orbitScreenStream;
            } catch (error) {
              orbitStatus.textContent = 'Connection error';
              showOrbitError(error);
            }
          };
          orbitStart?.addEventListener('click', async () => {
            orbitStart.disabled = true;
            try { await orbitApi.startSession(); orbitMessage.textContent = 'ORBIT session started. No capability has been enabled.'; }
            catch (error) { showOrbitError(error); }
            await refreshOrbitStatus();
          });
          orbitAppControl?.addEventListener('click', async () => {
            orbitAppControl.disabled = true;
            try {
              const status = await orbitApi.getStatus();
              if (!status.app_control && !window.confirm('اجازه می‌دهی ORBIT برنامه‌های مجاز ویندوز و نشانی‌های وب را باز کند؟')) {
                orbitMessage.textContent = 'فعال‌سازی اجرای برنامه‌ها لغو شد.';
              } else {
                await orbitApi.setPermission('app_control', !status.app_control);
                saveOrbitPermissionPrefs({ app_control: !status.app_control });
                orbitMessage.textContent = status.app_control ? 'مجوز اجرای برنامه‌ها لغو شد.' : 'مجوز اجرای برنامه‌ها فعال شد؛ فقط برنامه‌های مجاز قابل اجرا هستند.';
              }
            } catch (error) { showOrbitError(error); }
            await refreshOrbitStatus();
          });
          orbitBrowserControl?.addEventListener('click', async () => {
            orbitBrowserControl.disabled = true;
            try {
              const status = await orbitApi.getStatus();
              if (!status.browser_control && !window.confirm('اجازه می‌دهی ORBIT در Chrome اختصاصی خود تب‌ها و عناصر قابل‌مشاهده را بررسی کند و در کادرهای متنی تایپ کند؟ ORBIT بدون تأیید جداگانه هیچ پیامی ارسال یا فرمی را ثبت نمی‌کند. با لغو این مجوز، Chrome اختصاصی ORBIT بسته می‌شود.')) {
                orbitMessage.textContent = 'فعال‌سازی کنترل مرورگر لغو شد.';
              } else {
                if (status.browser_control) orbitBrowserContext = '';
                await orbitApi.setPermission('browser_control', !status.browser_control);
                saveOrbitPermissionPrefs({ browser_control: !status.browser_control });
                orbitMessage.textContent = status.browser_control ? 'مجوز کنترل مرورگر لغو شد.' : 'مجوز کنترل مرورگر فعال شد.';
              }
            } catch (error) { showOrbitError(error); }
            await refreshOrbitStatus();
          });
          orbitPointer?.addEventListener('click', async () => {
            orbitPointer.disabled = true;
            try {
              const status = await orbitApi.getStatus();
              await orbitApi.setPermission('pointer_control', !status.pointer_control);
              saveOrbitPermissionPrefs({ pointer_control: !status.pointer_control });
              orbitMessage.textContent = status.pointer_control ? 'Mouse control permission revoked.' : 'Mouse control explicitly enabled. Move your mouse at any time to take control back.';
            } catch (error) { showOrbitError(error); }
            await refreshOrbitStatus();
          });
          orbitStop?.addEventListener('click', async () => {
            orbitStop.disabled = true;
            try { stopOrbitWakeListening(); stopOrbitScreenPreview(); await orbitApi.stopAll(); orbitMessage.textContent = 'Emergency stop completed. All ORBIT permissions are off.'; }
            catch (error) { showOrbitError(error); }
            await refreshOrbitStatus();
          });
          orbitScreenButton?.addEventListener('click', () => {
            if (orbitScreenStream) {
              stopOrbitScreenPreview();
              saveOrbitPermissionPrefs({ screen_preview: false, pointer_control: false });
              return;
            }
            if (!navigator.mediaDevices?.getDisplayMedia) {
              if (orbitScreenStatus) orbitScreenStatus.textContent = 'Screen capture is unavailable in this runtime.';
              return;
            }
            // Launch the native picker synchronously within this click gesture.
            const picker = navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 15 }, audio: false });
            picker.then(async (stream) => {
              try {
                const session = await orbitApi.getStatus();
                if (!session.session_active) {
                  stream.getTracks().forEach(track => track.stop());
                  if (orbitScreenStatus) orbitScreenStatus.textContent = 'Start an ORBIT session before sharing.';
                  return;
                }
                await orbitApi.setPermission('screen_preview', true);
                saveOrbitPermissionPrefs({ screen_preview: true });
                orbitScreenStream = stream;
                const selectedTrack = stream.getVideoTracks()[0];
                orbitScreenCaptureSurface = selectedTrack?.getSettings?.().displaySurface || null;
                if (orbitScreenVideo) {
                  orbitScreenVideo.srcObject = stream;
                  orbitScreenVideo.hidden = false;
                  await orbitScreenVideo.play().catch(() => {});
                }
                if (orbitScreenStatus) orbitScreenStatus.textContent = 'Screen preview active · one frame per sent message';
                if (orbitScreenButton) orbitScreenButton.textContent = 'Stop screen preview';
                stream.getVideoTracks().forEach(track => track.addEventListener('ended', stopOrbitScreenPreview, { once: true }));
                await refreshOrbitStatus();
              } catch (error) {
                stream.getTracks().forEach(track => track.stop());
                stopOrbitScreenPreview();
                showOrbitError(error);
              }
            }).catch(error => {
              if (orbitScreenStatus) orbitScreenStatus.textContent = error?.name === 'NotAllowedError' ? 'Screen sharing cancelled.' : (error?.message || 'Could not start screen sharing.');
            });
          });
          orbitTestPointerButton?.addEventListener('click', async () => {
            orbitTestPointerButton.disabled = true;
            try {
              const status = await orbitApi.getStatus();
              if (!status.session_active || !status.pointer_control || !status.screen_preview) {
                throw new Error('ابتدا نشست، مجوز موس و اشتراک‌گذاری صفحه کامل نمایشگر را فعال کن.');
              }
              if (!orbitScreenStream || orbitScreenCaptureSurface !== 'monitor') {
                throw new Error('در پنجره اشتراک‌گذاری، گزینه نمایشگر کامل (Entire screen) را انتخاب کن؛ پنجره و تب مرورگر برای کنترل موس پشتیبانی نمی‌شوند.');
              }
              const video = orbitScreenVideo;
              if (!video || !video.videoWidth || !video.videoHeight) throw new Error('تصویر نمایشگر هنوز آماده نیست.');
              const bounds = await orbitApi.getScreenBounds();
              if (bounds.monitor_count !== 1) throw new Error('برای آزمون فعلی فقط یک نمایشگر را متصل نگه دار.');
              if (Math.abs((bounds.width / bounds.height) - (video.videoWidth / video.videoHeight)) > 0.02) {
                throw new Error('ابعاد تصویر اشتراک‌گذاری‌شده با نمایشگر اصلی تطبیق ندارد.');
              }
              orbitMessage.textContent = 'در حال پس‌گرفتن کنترل از ورودی انسانی؛ موس و صفحه‌کلید را رها کن…';
              const deadline = Date.now() + 7000;
              let current = await orbitApi.getStatus();
              while (current.session_active && current.pointer_control && current.pointer_owner !== 'orbit' && Date.now() < deadline) {
                await new Promise(resolve => setTimeout(resolve, 120));
                current = await orbitApi.getStatus();
              }
              if (!current.session_active || !current.pointer_control || current.pointer_owner !== 'orbit') {
                throw new Error('کنترل موس برنگشت. موس و صفحه‌کلید را رها کن و دوباره آزمایش را بزن.');
              }
              await orbitApi.movePointerRelative(500, 500);
              orbitMessage.textContent = 'آزمون موفق بود؛ نشانگر به مرکز نمایشگر منتقل شد.';
              window.REPLIK_ORBIT_HUD?.('آزمون موس موفق بود؛ نشانگر به مرکز نمایشگر رفت.');
            } catch (error) {
              showOrbitError(error);
              window.REPLIK_ORBIT_HUD?.('آزمون موس ناموفق بود: ' + (error?.message || error));
            } finally {
              await refreshOrbitStatus();
            }
          });
          orbitRefresh?.addEventListener('click', refreshOrbitStatus);
          refreshOrbitStatus();
        }

        const orbitVoiceWakeButton = el('orbitVoiceWakeBtn');
        const orbitVoiceStatusLabel = el('orbitVoiceStatus');
        const refreshOrbitVoiceControls = () => {
          setOrbitLivePhase(orbitLivePhase, orbitLivePhaseDetail);
        };
        orbitVoiceWakeButton?.addEventListener('click', async () => {
          orbitVoiceWakeButton.disabled = true;
          try {
            if (orbitWakeActive) {
              await stopOrbitLiveCall();
            } else {
              if (typeof Auth === 'undefined' || !Auth?.headers || !Auth.get()) throw new Error('ابتدا وارد حساب REPLIK شو تا تماس زنده Gemini فعال شود.');
              const consentMessage = state.settings.language === 'Persian'
                ? 'اجازه می‌دهی میکروفون برای تماس زنده با Gemini فعال شود؟ صدای ورودی و تصویر صفحه‌ای که خودت به اشتراک می‌گذاری برای پاسخ زنده پردازش می‌شوند. هر زمان می‌توانی تماس را متوقف کنی.'
                : 'Allow microphone access for a Gemini Live call? Audio and any screen you choose to share are streamed for live processing. You can stop the call at any time.';
              if (!window.confirm(consentMessage)) return;
              await startOrbitWakeListening();
            }
            saveOrbitPermissionPrefs({ microphone_control: !!orbitLiveCallActive });
            el('orbitRefreshBtn')?.click();
          } catch (error) {
            saveOrbitPermissionPrefs({ microphone_control: false });
            const reason = error?.name === 'NotAllowedError'
              ? 'اجازه میکروفون رد شد. مجوز Microphone را در تنظیمات حریم خصوصی ویندوز و برنامه بررسی کن.'
              : error?.name === 'NotFoundError'
                ? 'هیچ میکروفونی در ویندوز پیدا نشد.'
                : error?.name === 'NotReadableError'
                  ? 'میکروفون مشغول برنامه دیگری است یا ویندوز دسترسی را مسدود کرده است.'
                  : (error?.message || String(error));
            setOrbitLivePhase('failed', reason);
            if (orbitVoiceStatusLabel) orbitVoiceStatusLabel.textContent = reason;
            window.REPLIK_ORBIT_HUD?.(reason);
          } finally {
            orbitVoiceWakeButton.disabled = false;
            refreshOrbitVoiceControls();
          }
        });
        refreshOrbitVoiceControls();

        // Bind dynamic controls inside modal
        settingsBody.querySelectorAll('[data-color-mode]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const mode = btn.getAttribute('data-color-mode');
            applyColorMode(mode);
            savePrefs();
            renderSettingsBody();
            showToast('Mode: ' + mode);
          });
        });

        settingsBody.querySelectorAll('[data-theme-pick]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const name = btn.getAttribute('data-theme-pick');
            applyTheme(name);
            savePrefs();
            renderSettingsBody();
            showToast('Theme: ' + name);
          });
        });

        const orbitGeminiKeyStatus = el('orbitGeminiKeyStatus');
        const orbitGeminiKeyButton = el('orbitGeminiKeyBtn');
        const orbitGeminiRemoveKeyButton = el('orbitGeminiRemoveKeyBtn');
        const refreshOrbitGeminiKeyStatus = async () => {
          if (!orbitGeminiKeyStatus) return;
          if (!window.REPLIK_ORBIT?.hasGeminiApiKey) {
            orbitGeminiKeyStatus.textContent = 'Windows desktop only';
            if (orbitGeminiKeyButton) orbitGeminiKeyButton.disabled = true;
            if (orbitGeminiRemoveKeyButton) orbitGeminiRemoveKeyButton.disabled = true;
            return;
          }
          try {
            const hasKey = await window.REPLIK_ORBIT.hasGeminiApiKey();
            orbitGeminiKeyStatus.textContent = hasKey ? 'Gemini key saved securely' : 'Gemini key not configured';
            if (orbitGeminiRemoveKeyButton) orbitGeminiRemoveKeyButton.disabled = !hasKey;
          } catch (_) {
            orbitGeminiKeyStatus.textContent = 'Secure storage unavailable';
          }
        };
        if (orbitGeminiKeyButton) orbitGeminiKeyButton.addEventListener('click', async () => {
          await showOrbitGeminiSetupDialog();
          void refreshOrbitGeminiKeyStatus();
        });
        if (orbitGeminiRemoveKeyButton) orbitGeminiRemoveKeyButton.addEventListener('click', async () => {
          if (!window.REPLIK_ORBIT?.deleteGeminiApiKey) return;
          orbitGeminiRemoveKeyButton.disabled = true;
          try {
            await window.REPLIK_ORBIT.deleteGeminiApiKey();
            showToast('Gemini API key removed from Windows Credential Manager.');
          } catch (error) {
            showToast(error?.message || 'Could not remove Gemini API key.');
          }
          void refreshOrbitGeminiKeyStatus();
        });
        void refreshOrbitGeminiKeyStatus();

        const mLang = el('modalLangSelect');
        if (mLang) mLang.addEventListener('change', () => {
          applyLanguage(mLang.value);
          savePrefs();
          showToast('Language: ' + mLang.value);
        });

        settingsBody.querySelectorAll('[data-toggle]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const key = btn.getAttribute('data-toggle');
            s[key] = !s[key];
            if (key === 'skydiveVision' && state.skydiveActive) {
              mainArea.classList.toggle('skydive-watching', s.skydiveVision);
            }
            savePrefs();
            renderSettingsBody();
          });
        });

        settingsBody.querySelectorAll('[data-conn]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const c = btn.getAttribute('data-conn');
            s.connectors[c] = !s.connectors[c];
            savePrefs();
            renderSettingsBody();
            showToast(c + (s.connectors[c] ? ' enabled' : ' disabled'));
          });
        });

        const mModel = el('modalModelSelect');
        if (mModel) mModel.addEventListener('change', () => {
          const provider = modelCatalog[mModel.value] ? mModel.value : 'gemini';
          state.model = provider;
          state.modelId = provider === 'custom' ? state.customModelId : modelCatalog[provider].id;
          state.modelLabel = modelCatalog[provider].label;
          state.effort = modelCatalog[provider].provider;
          el('modelName').textContent = state.modelLabel;
          el('modelEffort').textContent = state.effort;
          savePrefs();
        });

        const customModelInput = el('customModelIdInput');
        if (customModelInput) customModelInput.addEventListener('change', () => {
          const modelId = customModelInput.value.trim().slice(0, 160);
          if (!modelId || /[\r\n]/.test(modelId)) { showToast('Custom model ID is invalid'); return; }
          state.customModelId = modelId;
          if (state.model === 'custom') state.modelId = modelId;
          savePrefs();
        });

        const testCustomModelBtn = el('testCustomModelBtn');
        if (testCustomModelBtn) testCustomModelBtn.addEventListener('click', async () => {
          if (testCustomModelBtn.disabled) return;
          const modelId = (customModelInput ? customModelInput.value : state.customModelId).trim().slice(0, 160);
          if (!modelId || /[\r\n]/.test(modelId)) { showToast('Custom model ID is invalid'); return; }
          testCustomModelBtn.disabled = true;
          testCustomModelBtn.textContent = 'Testing…';
          try {
            const response = await fetch(replikApi() + '/ai/custom-model/test', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json', ...Auth.headers() },
              body: JSON.stringify({ modelId })
            });
            const data = await response.json().catch(() => ({}));
            if (!response.ok || !data.ok) throw new Error(data.message || 'Custom model connection failed.');
            showToast('Connected · ' + (data.model || modelId));
            testCustomModelBtn.textContent = 'Connected';
          } catch (error) {
            showToast(error && error.message ? error.message : 'Custom model connection failed.');
            testCustomModelBtn.textContent = 'Test connection';
          } finally {
            testCustomModelBtn.disabled = false;
          }
        });

        const mEffort = el('modalEffortSelect');
        if (mEffort) mEffort.addEventListener('change', () => {
          state.effort = mEffort.value;
          el('modelEffort').textContent = state.effort;
          savePrefs();
        });

        const mApproval = el('modalApprovalSelect');
        if (mApproval) mApproval.addEventListener('change', () => {
          state.approval = mApproval.value;
          el('approvalLabel').textContent = state.approval;
          savePrefs();
        });
      }

      function openSettingsTab(tab) {
        state.settingsTab = tab || 'general';
        document.querySelectorAll('.settings-tab-btn').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-stab') === state.settingsTab);
        });
        openSettings();
      }

      function openSettings() {
        if (!settingsModal || !settingsBody || !settingsModalTitle) return;
        closeAllDropdowns();
        settingsModal.hidden = false;
        renderSettingsBody();
      }

      el('openSettingsBtn').addEventListener('click', () => openSettingsTab('general'));
      el('closeSettingsBtn').addEventListener('click', () => { settingsModal.hidden = true; });
      settingsModal.addEventListener('click', (e) => {
        if (e.target === settingsModal) settingsModal.hidden = true;
      });

      document.querySelectorAll('.settings-tab-btn').forEach((btn) => {
        btn.addEventListener('click', () => {
          state.settingsTab = btn.getAttribute('data-stab');
          document.querySelectorAll('.settings-tab-btn').forEach((b) => b.classList.toggle('active', b === btn));
          renderSettingsBody();
        });
      });

      document.querySelectorAll('[data-action]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const act = btn.getAttribute('data-action');
          closeAllDropdowns();
          if (act === 'open-settings') openSettings();
          if (act === 'new-chat') startNewChat();
          if (act === 'toast') showToast(btn.getAttribute('data-msg'));
        });
      });

      // Global Keyboard Shortcuts
      document.addEventListener('keydown', (e) => {
        const mod = e.metaKey || e.ctrlKey;
        if (e.ctrlKey && e.code === 'Space') {
          e.preventDefault();
          toggleORBIT();
        } else if (mod && e.key.toLowerCase() === 'k') {
          e.preventDefault();
          openSearch();
        } else if (mod && e.key === ',') {
          e.preventDefault();
          openSettings();
        } else if (mod && e.key.toLowerCase() === 'b') {
          e.preventDefault();
          toggleSidebar();
        } else if (mod && e.key.toLowerCase() === 'n') {
          e.preventDefault();
          startNewChat();
        } else if (e.key === 'Escape') {
          settingsModal.hidden = true;
          searchModal.hidden = true;
          closeAllDropdowns();
        }
      });
    })();
  