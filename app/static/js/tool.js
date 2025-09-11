// app/static/js/tool.js
document.addEventListener('DOMContentLoaded', () => {
  const shell = document.getElementById('boardShell');
  const grid  = document.getElementById('gridWrapper');

  /* ================= 공통 유틸 ================= */
  // ★ 상태 추가: otherstop(기타정지)
  const STATES = ['idle','noplanned','otherstop','repair','done'];

  function labelFor(id, s){
    if (s==='noplanned') return `${id} 계획정지`;
    if (s==='otherstop') return `${id} 기타정지`;   // ★ 추가
    if (s==='repair')    return `${id} 정비중`;
    if (s==='done')      return `${id} 정비완료`;
    return id; // idle
  }

  function fmtKST(ms){
    if(!ms) return '';
    const d = new Date(+ms);
    const p = new Intl.DateTimeFormat('ko-KR',{
      timeZone:'Asia/Seoul',
      year:'numeric', month:'2-digit', day:'2-digit',
      hour:'2-digit', minute:'2-digit', hour12:false
    }).formatToParts(d).reduce((a,p)=>(a[p.type]=p.value,a),{});
    return `${p.year}-${p.month}-${p.day} ${p.hour}:${p.minute}`;
  }

  function applyState(btn, state, id, doneAtMs){
    // ★ 유효성 목록에 otherstop 추가
    const VALID = ['idle','noplanned','otherstop','repair','done'];
    if (!VALID.includes(state)) state = 'idle';

    btn.dataset.state    = state;
    btn.dataset.doneAtMs = doneAtMs || '';

    // ★ 클래스 제거/추가에 state-otherstop 포함
    btn.classList.remove('state-idle','state-noplanned','state-otherstop','state-repair','state-done');
    btn.classList.add(`state-${state}`);

    btn.querySelector('.btn-label').textContent = labelFor(id, state);

    const t = btn.querySelector('.btn-subtime');
    if (state==='done' && doneAtMs){
      t.textContent = fmtKST(doneAtMs);
      t.style.visibility = 'visible';
    } else {
      t.textContent = '';
      t.style.visibility = 'hidden';
    }
  }

  // 서버: 상태 업데이트 (성공 시 서버가 돌려주는 머신 객체 반환)
  async function postUpdate(id, next){
    try{
      const r = await fetch('/api/update', {
        method:'POST',
        headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ machine_id:id, next_state:next })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      return (j && j.ok) ? (j.machine || null) : null;
    }catch(e){
      console.error('[update] 실패:', e);
      return null;
    }
  }

  /* ============== 상태 선택 모달 ============== */
  let modal, modalBackdrop, modalForm, modalConfirmBtn, modalCancelBtn;
  let currentTargetBtn = null;

  function ensureStateModal(){
    if (modal) return;
    modalBackdrop = document.createElement('div');
    modalBackdrop.className = 'state-modal-backdrop';
    modalBackdrop.innerHTML = `
      <div class="state-modal" role="dialog" aria-modal="true" aria-labelledby="stateModalTitle">
        <h3 id="stateModalTitle">상태 선택</h3>
        <form class="state-form">
          <div class="state-list">
            ${[
              ['idle','가동중'],
              ['noplanned','계획정지'],
              ['otherstop','기타정지'],   /* ★ 추가 */
              ['repair','정비중'],
              ['done','정비완료'],
            ].map(([val,label]) => `
              <label class="state-option">
                <input type="radio" name="state" value="${val}">
                <span class="swatch swatch-${val}"></span>
                <span>${label}</span>
              </label>
            `).join('')}
          </div>
          <div class="actions">
            <button type="button" class="btn-cancel">취소</button>
            <button type="submit" class="btn-primary">확인</button>
          </div>
        </form>
      </div>
    `;
    document.body.appendChild(modalBackdrop);

    modal = modalBackdrop.querySelector('.state-modal');
    modalForm = modalBackdrop.querySelector('.state-form');
    modalConfirmBtn = modalForm.querySelector('.btn-primary');
    modalCancelBtn  = modalForm.querySelector('.btn-cancel');

    // 닫기 동작
    modalBackdrop.addEventListener('click', (e)=>{
      if (e.target === modalBackdrop) closeStateModal();
    });
    modalCancelBtn.addEventListener('click', closeStateModal);
    window.addEventListener('keydown', (e)=>{
      if (modalBackdrop.classList.contains('open') && e.key === 'Escape') closeStateModal();
    });

    // 확인 → 서버 저장
    modalForm.addEventListener('submit', async (e)=>{
      e.preventDefault();
      if (!currentTargetBtn) return;
      const fd = new FormData(modalForm);
      const next = fd.get('state');
      if (!next) return;

      const machine = await postUpdate(currentTargetBtn.dataset.id, next);
      if (machine) {
        applyState(currentTargetBtn, machine.state || next, currentTargetBtn.dataset.id, machine.done_at_ms || '');
        closeStateModal();
      } else {
        alert('서버 오류로 상태를 바꾸지 못했습니다.');
      }
    });
  }

  function openStateModal(btn){
    ensureStateModal();
    currentTargetBtn = btn;

    // 현재 상태 프리셀렉트
    const cur = btn.dataset.state || 'idle';
    modalForm.querySelectorAll('input[name="state"]').forEach(r => r.checked = (r.value === cur));

    modalBackdrop.classList.add('open');

    // 포커스
    setTimeout(()=> {
      const checked = modalForm.querySelector('input[name="state"]:checked');
      (checked || modalConfirmBtn).focus();
    }, 0);
  }
  function closeStateModal(){
    modalBackdrop?.classList.remove('open');
    currentTargetBtn = null;
  }

  /* ======= 레이아웃 최적화 & 화면 맞춤 ======= */
  const MAX_SCALE = 2.0;          // 확대 상한
  const SCROLL_THRESHOLD = 0.99;  // 이보다 작게 축소해야 하면 스크롤 모드 전환

  function measureScale(cols, zoneW, availW, availH) {
    grid.style.setProperty('--cols', cols);
    grid.style.setProperty('--zone-w', zoneW + 'px');

    // 초기화
    grid.style.transform = 'none';
    grid.style.width = 'auto';
    grid.style.height = 'auto';

    const naturalW = grid.scrollWidth;
    const naturalH = grid.scrollHeight;

    const PAD = 2; // 미세 잘림 방지
    const scaleRaw = Math.min((availW - PAD)/naturalW, (availH - PAD)/naturalH);
    const scale = Math.min(scaleRaw, MAX_SCALE);

    return { scale, naturalW, naturalH };
  }

  function applyScale(scale, naturalW, naturalH){
    grid.style.transformOrigin = 'top left';
    grid.style.transform = `scale(${scale})`;
    grid.style.width  = naturalW + 'px';
    grid.style.height = naturalH + 'px';
  }

  function fitToScreen(){
    if (!shell || !grid) return;
    const availW = shell.clientWidth;
    const availH = shell.clientHeight;

    const GAP = 8;        // grid gap (tool.css와 일치)
    const H_PADDING = 24; // grid-wrapper 좌우 padding: 8px 12px → 24

    const COLS = [3, 4, 5]; // 열 후보

    let best = { scale: 0, cols: 3, zoneW: 520, naturalW: 0, naturalH: 0 };

    for (const c of COLS) {
      const targetW = (availW - H_PADDING - GAP * (c - 1)) / c;
      const widths = [
        targetW * 0.85, targetW * 0.9, targetW * 0.95,
        targetW,
        targetW * 1.05, targetW * 1.1, targetW * 1.15
      ];

      for (const w of widths) {
        const m = measureScale(c, Math.max(360, Math.floor(w)), availW, availH);
        if (m.scale > best.scale) {
          best = { scale: m.scale, cols: c, zoneW: Math.max(360, Math.floor(w)), naturalW: m.naturalW, naturalH: m.naturalH };
          if (best.scale >= MAX_SCALE - 0.001) break;
        }
      }
    }

    // 최종 레이아웃 적용
    grid.style.setProperty('--cols', best.cols);
    grid.style.setProperty('--zone-w', best.zoneW + 'px');

    // 축소가 많이 필요하면 스크롤 모드로 전환
    if (best.scale < SCROLL_THRESHOLD) {
      shell.classList.add('scroll-mode');
      grid.style.transform = 'none';
      grid.style.width = 'auto';
      grid.style.height = 'auto';
    } else {
      shell.classList.remove('scroll-mode');
      applyScale(best.scale, best.naturalW, best.naturalH);
    }
  }

  window.addEventListener('resize', () => requestAnimationFrame(fitToScreen));

  /* ======= 상태 로드 & 렌더 ======= */
  async function fetchStatusAndRender(){
    try{
      const res = await fetch('/api/status');
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const items = data.machines || [];

      // 구역별 묶기
      const zones = {};
      items.forEach(m => { (zones[m.zone] ||= []).push(m); });
      const zoneNames = Object.keys(zones).sort();

      // 최초 렌더: zone 섹션 생성
      if (grid.dataset.built !== '1'){
        grid.innerHTML = '';
        zoneNames.forEach(z => {
          const zoneDiv = document.createElement('div');
          zoneDiv.className = 'zone';

          const title = document.createElement('div');
          title.className = 'zone-title';
          title.textContent = `라인 ${z}`;

          const cont = document.createElement('div');
          cont.className = 'button-container';
          cont.dataset.zone = z;

          zoneDiv.appendChild(title);
          zoneDiv.appendChild(cont);
          grid.appendChild(zoneDiv);
        });
        grid.dataset.built = '1';
      }

      // 버튼 생성/업데이트
      zoneNames.forEach(z => {
        const cont = grid.querySelector(`.button-container[data-zone="${z}"]`);
        zones[z].sort((a,b)=>a.id.localeCompare(b.id)).forEach(m => {
          let btn = cont.querySelector(`button[data-id="${m.id}"]`);
          if (!btn){
            btn = document.createElement('button');
            btn.className = 'machine-button';
            btn.dataset.id = m.id;
            btn.dataset.zone = z;

            const lbl = document.createElement('div'); lbl.className = 'btn-label';
            const sub = document.createElement('div'); sub.className = 'btn-subtime';
            btn.appendChild(lbl); btn.appendChild(sub);

            // 클릭 → 상태 선택 모달
            btn.addEventListener('click', () => openStateModal(btn));
            // btn.addEventListener('contextmenu', (e)=>{ e.preventDefault(); openStateModal(btn); });

            cont.appendChild(btn);
          }
          applyState(btn, m.state, m.id, m.done_at_ms);
        });
      });

      // 렌더 후 화면 맞춤
      requestAnimationFrame(fitToScreen);
    }catch(err){
      console.error('[status] 조회 실패:', err);
      // alert('상태 조회에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    }
  }

  // 초기 로드 + 10초마다 갱신
  fetchStatusAndRender();
  setInterval(fetchStatusAndRender, 10000);

  // (선택) 내보내기 버튼 – index.html에서 주석 처리 상태
  document.getElementById('btnExportCSV')?.addEventListener('click', () => {
    location.href = '/export/csv';
  });
  document.getElementById('btnExportTXT')?.addEventListener('click', () => {
    location.href = '/export/txt';
  });
});
