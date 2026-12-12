(() => {
  const DATA = window.LAOFANGU_DATA;
  if (!DATA) {
    document.body.innerHTML = "<p style='padding:40px'>無法載入 data.js 資料。</p>";
    return;
  }

  const RECIPES = DATA.recipes;
  const TIPS = DATA.tips;
  const RECIPE_BY_ID = Object.fromEntries(RECIPES.map(r => [r.id, r]));
  const TIP_BY_ID = Object.fromEntries(TIPS.map(t => [t.id, t]));

  const RECIPE_CATS = ["豬肉料理", "牛羊肉料理", "雞鴨禽類", "海鮮河鮮", "素菜豆製品蛋類", "湯羹燉品", "主食飯麵餅", "甜點烘焙", "涼菜醬料其他"];
  const ING_TAGS = ["牛肉", "豬肉", "羊肉", "雞鴨鵝", "魚蝦蟹海鮮", "豆腐豆製品", "蛋類", "飯麵主食", "菌菇蔬菜"];
  const METHOD_TAGS = ["快炒爆炒", "燉燜紅燒", "油炸酥脆", "清蒸扣蒸", "煎烤烙餅", "滷煮汆燙", "麵點烘焙"];
  const SCENE_TAGS = ["家常快手", "下飯神器", "日式定食便當", "宴客硬菜", "精準碗汁", "免油炸", "需高壓鍋", "精簡備料"];

  const TIP_STAGES = [
    { order: 1, label: "① 備料去腥", cat: "食材處理與去腥" },
    { order: 2, label: "② 刀工醃製", cat: "刀工上漿與醃製" },
    { order: 3, label: "③ 焯水過油", cat: "焯水過油與防粘鍋" },
    { order: 4, label: "④ 調汁調味", cat: "調味料用法與黃金比例" },
    { order: 5, label: "⑤ 落料順序", cat: "落料時機與順序" },
    { order: 6, label: "⑥ 火候收汁", cat: "火候油溫與收汁" },
    { order: 7, label: "⑦ 提鮮收尾", cat: "高湯底味與提鮮秘訣" },
  ];
  const APPLIES_TAGS = ["豬肉", "牛羊肉", "雞鴨禽類", "魚蝦海鮮", "豆腐蔬菜", "麵飯主食", "萬用通用"];

  const RECIPE_SORTS = [
    { value: "default", label: "預設分類順序" },
    { value: "steps_asc", label: "步驟由少到多（最快上手）" },
    { value: "ing_asc", label: "備料由少到多（最精簡）" },
    { value: "tips_desc", label: "撇步含金量最高（學最多）" },
    { value: "diff_asc", label: "難度由淺入深（新手優先）" },
    { value: "fav_first", label: "我的收藏優先" },
  ];

  const TIP_SORTS = [
    { value: "stage_asc", label: "按煮飯流程（①備料 → ⑦收尾）" },
    { value: "applies_group", label: "按適用食材排序" },
    { value: "dish_alpha", label: "按出處菜式排序" },
    { value: "fav_first", label: "我的收藏優先" },
  ];

  function safeLoad(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key) || fallback); }
    catch { return JSON.parse(fallback); }
  }
  function safeSave(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch {}
  }

  // State
  const state = {
    tab: "recipes", // recipes | tips | favorites
    channel: "ALL", // ALL | laofangu | masa
    query: "",
    activePreset: null,
    // Recipe filters
    rCat: "ALL",
    rIngs: new Set(),
    rMethod: "ALL",
    rScene: "ALL",
    rSort: "default",
    // Tip filters
    tStage: 0, // 0 = ALL
    tApplies: "ALL",
    tSort: "stage_asc",
    // UI
    currentModalId: null,
    focusMode: false,
    // Persisted
    favRecipes: new Set(safeLoad("lfg_fav_recipes", "[]")),
    favTips: new Set(safeLoad("lfg_fav_tips", "[]")),
    checks: safeLoad("lfg_checks", "{}"),
  };

  // DOM refs
  const $ = id => document.getElementById(id);
  const searchInput = $("searchInput");
  const btnClearSearch = $("btnClearSearch");
  const sortSelect = $("sortSelect");
  const filterGroups = $("filterGroups");
  const resultsGrid = $("resultsGrid");
  const resultSummaryText = $("resultSummaryText");
  const btnResetFilters = $("btnResetFilters");
  const emptyState = $("emptyState");
  const controlsPanel = $("controlsPanel");

  const recipeModal = $("recipeModal");
  const modalSheet = $("modalSheet");
  const modalBadges = $("modalBadges");
  const modalTitle = $("modalTitle");
  const modalBody = $("modalBody");
  const btnFocusMode = $("btnFocusMode");
  const btnCopyChatGPT = $("btnCopyChatGPT");
  const btnModalFav = $("btnModalFav");
  const btnModalYoutube = $("btnModalYoutube");
  const toastEl = $("toast");

  function saveFavs() {
    safeSave("lfg_fav_recipes", [...state.favRecipes]);
    safeSave("lfg_fav_tips", [...state.favTips]);
  }

  function saveChecks() {
    safeSave("lfg_checks", state.checks);
  }

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.remove("hidden");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.add("hidden"), 2200);
  }

  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function highlightQuery(text) {
    const safe = escHtml(text);
    const q = state.query.trim();
    if (!q) return safe;
    const tokens = q.split(/\s+/).filter(Boolean).map(t => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (!tokens.length) return safe;
    const re = new RegExp(`(${tokens.join("|")})`, "gi");
    return safe.replace(re, "<mark>$1</mark>");
  }

  function highlightStepKeywords(text) {
    let html = escHtml(text);
    html = html.replace(
      /(大火|中火|中小火|小火|微火|旺火|文火|冷水下鍋|沸水|開水|油溫[^，。；、\s]{0,6}|[三四五六七八九]成熱?|[0-9]+度|復炸|滑油|勾芡|淋[入上]?明油|鍋邊[淋烹][^，。；、]{0,4})/g,
      '<span class="kw-heat">$1</span>'
    );
    html = html.replace(
      /([0-9一二兩三四五六七八九十半]+[至~到\-]?[0-9一二兩三四五六七八九十]*\s*(?:分鐘|小時|秒鐘|秒|天|晚))/g,
      '<span class="kw-time">$1</span>'
    );
    return html;
  }

  function matchesQuery(text, query) {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    const hay = text.toLowerCase();
    return q.split(/\s+/).every(tok => hay.includes(tok));
  }

  function recipeSearchText(r) {
    return [
      r.dish_name, r.category, r.cooking_method,
      ...r.ingredients, ...r.seasonings, ...r.steps, ...r.key_tips,
      ...r.method_tags, ...r.ingredient_tags, ...r.scene_tags
    ].join(" ");
  }

  function tipSearchText(t) {
    return [t.title, t.category, t.stage, t.technique, t.why, t.source_dish, ...t.applies_to].join(" ");
  }

  function getFilteredRecipes() {
    let list = RECIPES.filter(r => {
      if (state.channel !== "ALL" && r.channel !== state.channel) return false;
      if (state.rCat !== "ALL" && r.category !== state.rCat) return false;
      if (state.rMethod !== "ALL" && !r.method_tags.includes(state.rMethod)) return false;
      if (state.rScene !== "ALL" && !r.scene_tags.includes(state.rScene)) return false;
      if (state.rIngs.size > 0) {
        for (const ing of state.rIngs) {
          if (!r.ingredient_tags.includes(ing)) return false;
        }
      }
      if (state.query.trim() && !matchesQuery(recipeSearchText(r), state.query)) return false;
      return true;
    });

    const catOrder = c => {
      const i = RECIPE_CATS.indexOf(c);
      return i === -1 ? 99 : i;
    };

    list = [...list];
    switch (state.rSort) {
      case "steps_asc":
        list.sort((a, b) => a.step_count - b.step_count || a.ingredient_count - b.ingredient_count);
        break;
      case "ing_asc":
        list.sort((a, b) => a.ingredient_count - b.ingredient_count || a.step_count - b.step_count);
        break;
      case "tips_desc":
        list.sort((a, b) => b.total_tips_count - a.total_tips_count || b.tip_count - a.tip_count);
        break;
      case "diff_asc":
        list.sort((a, b) => a.difficulty - b.difficulty || a.step_count - b.step_count);
        break;
      case "fav_first":
        list.sort((a, b) => (state.favRecipes.has(b.id) ? 1 : 0) - (state.favRecipes.has(a.id) ? 1 : 0) || a.index - b.index);
        break;
      default:
        list.sort((a, b) => catOrder(a.category) - catOrder(b.category) || a.index - b.index);
    }
    return list;
  }

  function getFilteredTips() {
    let list = TIPS.filter(t => {
      if (state.channel !== "ALL" && t.channel !== state.channel) return false;
      if (state.tStage !== 0 && t.stage_order !== state.tStage) return false;
      if (state.tApplies !== "ALL" && !t.applies_to.includes(state.tApplies)) return false;
      if (state.query.trim() && !matchesQuery(tipSearchText(t), state.query)) return false;
      return true;
    });

    list = [...list];
    switch (state.tSort) {
      case "applies_group":
        list.sort((a, b) => (a.applies_to[0] || "").localeCompare(b.applies_to[0] || "", "zh-Hant") || a.stage_order - b.stage_order);
        break;
      case "dish_alpha":
        list.sort((a, b) => (a.source_dish || "").localeCompare(b.source_dish || "", "zh-Hant"));
        break;
      case "fav_first":
        list.sort((a, b) => (state.favTips.has(b.id) ? 1 : 0) - (state.favTips.has(a.id) ? 1 : 0) || a.stage_order - b.stage_order);
        break;
      default:
        list.sort((a, b) => a.stage_order - b.stage_order || a.index - b.index);
    }
    return list;
  }

  function updateTabCounts() {
    const q = state.query.trim();
    const byChR = state.channel === "ALL" ? RECIPES : RECIPES.filter(r => r.channel === state.channel);
    const byChT = state.channel === "ALL" ? TIPS : TIPS.filter(t => t.channel === state.channel);
    const rCnt = q ? byChR.filter(r => matchesQuery(recipeSearchText(r), q)).length : byChR.length;
    const tCnt = q ? byChT.filter(t => matchesQuery(tipSearchText(t), q)).length : byChT.length;
    $("countRecipes").textContent = rCnt;
    $("countTips").textContent = tCnt;
    $("countFavs").textContent = state.favRecipes.size + state.favTips.size;
  }

  function renderSortOptions() {
    const opts = state.tab === "tips" ? TIP_SORTS : RECIPE_SORTS;
    const current = state.tab === "tips" ? state.tSort : state.rSort;
    sortSelect.innerHTML = opts.map(o => `<option value="${o.value}" ${o.value === current ? "selected" : ""}>${o.label}</option>`).join("");
  }

  function renderFilterGroups() {
    if (state.tab === "favorites") {
      controlsPanel.classList.add("hidden");
      return;
    }
    controlsPanel.classList.remove("hidden");

    if (state.tab === "recipes") {
      filterGroups.innerHTML = `
        <div class="filter-row">
          <div class="filter-row-label">主料分類</div>
          <div class="filter-pills">
            <button class="pill ${state.rCat === "ALL" ? "active-accent" : ""}" data-rcat="ALL">全部</button>
            ${RECIPE_CATS.map(c => `<button class="pill ${state.rCat === c ? "active-accent" : ""}" data-rcat="${c}">${c}</button>`).join("")}
          </div>
        </div>
        <div class="filter-row">
          <div class="filter-row-label">冰箱有咩</div>
          <div class="filter-pills">
            ${ING_TAGS.map(i => `<button class="pill ${state.rIngs.has(i) ? "active-sage" : ""}" data-ring="${i}">${state.rIngs.has(i) ? "✓ " : ""}${i}</button>`).join("")}
          </div>
        </div>
        <div class="filter-row">
          <div class="filter-row-label">烹調技法</div>
          <div class="filter-pills">
            <button class="pill ${state.rMethod === "ALL" ? "active" : ""}" data-rmethod="ALL">全部技法</button>
            ${METHOD_TAGS.map(m => `<button class="pill ${state.rMethod === m ? "active" : ""}" data-rmethod="${m}">${m}</button>`).join("")}
          </div>
        </div>
        <div class="filter-row">
          <div class="filter-row-label">場景特色</div>
          <div class="filter-pills">
            <button class="pill ${state.rScene === "ALL" ? "active-amber" : ""}" data-rscene="ALL">不限</button>
            ${SCENE_TAGS.map(s => `<button class="pill ${state.rScene === s ? "active-amber" : ""}" data-rscene="${s}">${s}</button>`).join("")}
          </div>
        </div>
      `;
    } else {
      filterGroups.innerHTML = `
        <div class="filter-row">
          <div class="filter-row-label">煮飯流程</div>
          <div class="filter-pills">
            <button class="pill ${state.tStage === 0 ? "active-accent" : ""}" data-tstage="0">全部階段</button>
            ${TIP_STAGES.map(s => `<button class="pill ${state.tStage === s.order ? "active-accent" : ""}" data-tstage="${s.order}">${s.label}</button>`).join("")}
          </div>
        </div>
        <div class="filter-row">
          <div class="filter-row-label">適用食材</div>
          <div class="filter-pills">
            <button class="pill ${state.tApplies === "ALL" ? "active-sage" : ""}" data-tapplies="ALL">全部適用</button>
            ${APPLIES_TAGS.map(a => `<button class="pill ${state.tApplies === a ? "active-sage" : ""}" data-tapplies="${a}">${a}</button>`).join("")}
          </div>
        </div>
      `;
    }
  }

  function hasActiveFilters() {
    if (state.query.trim()) return true;
    if (state.tab === "recipes") {
      return state.rCat !== "ALL" || state.rMethod !== "ALL" || state.rScene !== "ALL" || state.rIngs.size > 0;
    }
    if (state.tab === "tips") {
      return state.tStage !== 0 || state.tApplies !== "ALL";
    }
    return false;
  }

  function renderRecipeCard(r) {
    const starred = state.favRecipes.has(r.id);
    const previewTip = r.key_tips[0] || "";
    return `
      <article class="recipe-card" data-open-recipe="${r.id}">
        <div class="card-top">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="ch-badge ${escHtml(r.channel || "laofangu")}">${escHtml(r.channel_label || "老飯骨")}</span>
            <span class="cat-badge">${escHtml(r.category)}</span>
            <span class="diff-badge d${r.difficulty}">${escHtml(r.difficulty_label)}</span>
          </div>
          <button class="star-btn ${starred ? "starred" : ""}" data-fav-recipe="${r.id}" title="${starred ? "取消收藏" : "加入收藏"}">${starred ? "★" : "☆"}</button>
        </div>
        <h3 class="recipe-title">${highlightQuery(r.dish_name)}</h3>
        <p class="recipe-method">技法：${highlightQuery(r.cooking_method)}</p>
        <div class="recipe-metrics">
          <span>📋 ${r.step_count} 步驟</span>
          <span>🥬 ${r.ingredient_count} 種主配料</span>
          <span>💡 ${r.total_tips_count} 條撇步</span>
        </div>
        <div class="card-tags">
          ${r.ingredient_tags.slice(0, 3).map(t => `<span class="mini-tag ing">${escHtml(t)}</span>`).join("")}
          ${r.scene_tags.slice(0, 3).map(t => `<span class="mini-tag scene">${escHtml(t)}</span>`).join("")}
        </div>
        ${previewTip ? `<div class="card-tip-preview"><div class="card-tip-preview-text">💡 ${highlightQuery(previewTip)}</div></div>` : ""}
      </article>
    `;
  }

  function renderTipCard(t) {
    const starred = state.favTips.has(t.id);
    const linkedId = t.linked_recipe_ids && t.linked_recipe_ids[0];
    const sourceHtml = linkedId
      ? `<button class="source-btn" data-open-recipe="${linkedId}">🍲 睇原食譜：${escHtml(t.source_dish)}</button>`
      : `<span class="source-static">出處：${escHtml(t.source_dish || "老飯骨教學")}</span>`;

    return `
      <article class="tip-card">
        <div class="card-top">
          <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
            <span class="ch-badge ${escHtml(t.channel || "laofangu")}">${escHtml(t.channel_label || "老飯骨")}</span>
            <span class="stage-badge stage-${t.stage_order}">${escHtml(t.stage)}</span>
          </div>
          <button class="star-btn ${starred ? "starred" : ""}" data-fav-tip="${t.id}" title="${starred ? "取消收藏" : "加入收藏"}">${starred ? "★" : "☆"}</button>
        </div>
        <h3 class="tip-title">${highlightQuery(t.title)}</h3>
        <p class="tip-block"><strong>具體做法：</strong>${highlightQuery(t.technique)}</p>
        <div class="tip-why"><strong>背後原理：</strong>${highlightQuery(t.why)}</div>
        <div class="tip-footer">
          <div class="card-tags">
            ${t.applies_to.map(a => `<span class="mini-tag ing">${escHtml(a)}</span>`).join("")}
          </div>
          ${sourceHtml}
        </div>
      </article>
    `;
  }

  function render() {
    updateTabCounts();
    renderSortOptions();
    renderFilterGroups();

    // Update active tab UI
    document.querySelectorAll(".tab-btn").forEach(btn => {
      const active = btn.dataset.tab === state.tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", active ? "true" : "false");
    });

    // Update channel pills active UI
    document.querySelectorAll(".channel-pill").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.channel === state.channel);
    });

    // Update quick pills active UI
    document.querySelectorAll(".channel-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      state.channel = btn.dataset.channel;
      render();
    });
  });

  document.querySelectorAll(".quick-pill").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.preset === state.activePreset);
    });

    btnClearSearch.classList.toggle("hidden", !state.query.trim());
    btnResetFilters.classList.toggle("hidden", !hasActiveFilters());

    if (state.tab === "recipes") {
      resultsGrid.classList.remove("tips-layout");
      const list = getFilteredRecipes();
      const totalR = state.channel === "ALL" ? RECIPES.length : RECIPES.filter(r => r.channel === state.channel).length;
      resultSummaryText.textContent = `顯示 ${list.length} / ${totalR} 道食譜`;
      if (!list.length) {
        resultsGrid.innerHTML = "";
        emptyState.classList.remove("hidden");
      } else {
        emptyState.classList.add("hidden");
        resultsGrid.innerHTML = list.map(renderRecipeCard).join("");
      }
    } else if (state.tab === "tips") {
      resultsGrid.classList.add("tips-layout");
      const list = getFilteredTips();
      const totalT = state.channel === "ALL" ? TIPS.length : TIPS.filter(t => t.channel === state.channel).length;
      resultSummaryText.textContent = `顯示 ${list.length} / ${totalT} 條煮食小撇步`;
      if (!list.length) {
        resultsGrid.innerHTML = "";
        emptyState.classList.remove("hidden");
      } else {
        emptyState.classList.add("hidden");
        resultsGrid.innerHTML = list.map(renderTipCard).join("");
      }
    } else {
      // Favorites tab
      resultsGrid.classList.remove("tips-layout");
      const favR = RECIPES.filter(r => state.favRecipes.has(r.id) && (!state.query.trim() || matchesQuery(recipeSearchText(r), state.query)));
      const favT = TIPS.filter(t => state.favTips.has(t.id) && (!state.query.trim() || matchesQuery(tipSearchText(t), state.query)));
      if (!favR.length && !favT.length) {
        resultsGrid.innerHTML = "";
        $("emptyTitle").textContent = "你仲未收藏任何食譜或小撇步";
        $("emptyDesc").textContent = "喺卡片右上角點一下「☆」，就可以把常用食譜同秘訣收藏落嚟，落廚時一秒打開！";
        emptyState.classList.remove("hidden");
      } else {
        emptyState.classList.add("hidden");
        let html = "";
        if (favR.length) {
          html += `<div class="section-divider">🍲 收藏的食譜（${favR.length}）</div>`;
          html += favR.map(renderRecipeCard).join("");
        }
        if (favT.length) {
          html += `<div class="section-divider">💡 收藏的小撇步（${favT.length}）</div>`;
          html += favT.map(renderTipCard).join("");
        }
        resultsGrid.innerHTML = html;
      }
    }
  }

  // Modal logic
  function openRecipeModal(rid) {
    const r = RECIPE_BY_ID[rid];
    if (!r) return;
    state.currentModalId = rid;
    renderModalContent(r);
    recipeModal.classList.remove("hidden");
    document.body.style.overflow = "hidden";
  }

  function closeRecipeModal() {
    recipeModal.classList.add("hidden");
    document.body.style.overflow = "";
    state.currentModalId = null;
  }

  function renderModalContent(r) {
    const starred = state.favRecipes.has(r.id);
    const recChecks = state.checks[r.id] || { ing: [], seas: [], steps: [] };

    modalBadges.innerHTML = `
      <span class="ch-badge ${escHtml(r.channel || "laofangu")}">${escHtml(r.channel_label || "老飯骨")}</span>
      <span class="cat-badge">${escHtml(r.category)}</span>
      <span class="diff-badge d${r.difficulty}">${escHtml(r.difficulty_label)}</span>
      ${r.method_tags.map(m => `<span class="mini-tag">${escHtml(m)}</span>`).join("")}
      ${r.scene_tags.map(s => `<span class="mini-tag scene">${escHtml(s)}</span>`).join("")}
    `;
    modalTitle.textContent = r.dish_name;
    btnModalFav.textContent = starred ? "★ 已收藏" : "☆ 收藏";
    btnModalFav.classList.toggle("active", starred);
    btnModalYoutube.href = r.url || "#";
    btnFocusMode.classList.toggle("active", state.focusMode);
    modalSheet.classList.toggle("focus-mode", state.focusMode);

    const linkedTips = (r.related_tip_ids || []).map(id => TIP_BY_ID[id]).filter(Boolean);

    modalBody.innerHTML = `
      <div class="modal-col">
        <div class="detail-card">
          <div class="detail-card-head">
            <h3>🥬 主料與配料（可勾選備料）</h3>
            <button class="btn-link" id="btnResetChecks">重置勾選</button>
          </div>
          <ul class="check-list">
            ${r.ingredients.map((item, idx) => {
              const checked = recChecks.ing.includes(idx);
              return `
                <li>
                  <label class="check-item ${checked ? "checked" : ""}">
                    <input type="checkbox" data-check-type="ing" data-check-idx="${idx}" ${checked ? "checked" : ""} />
                    <span>${escHtml(item)}</span>
                  </label>
                </li>
              `;
            }).join("")}
          </ul>
        </div>

        <div class="detail-card seasoning-card">
          <div class="detail-card-head">
            <h3>🥣 調味料與碗汁</h3>
          </div>
          <ul class="check-list">
            ${r.seasonings.map((item, idx) => {
              const checked = recChecks.seas.includes(idx);
              return `
                <li>
                  <label class="check-item ${checked ? "checked" : ""}">
                    <input type="checkbox" data-check-type="seas" data-check-idx="${idx}" ${checked ? "checked" : ""} />
                    <span>${escHtml(item)}</span>
                  </label>
                </li>
              `;
            }).join("")}
          </ul>
        </div>
      </div>

      <div class="modal-col">
        <div class="detail-card">
          <div class="detail-card-head">
            <h3>👨‍🍳 烹飪步驟（點擊步驟可標記完成）</h3>
          </div>
          <ol class="step-list">
            ${r.steps.map((step, idx) => {
              const done = recChecks.steps.includes(idx);
              return `
                <li class="step-item ${done ? "done" : ""}" data-step-idx="${idx}">
                  <div class="step-num">${done ? "✓" : idx + 1}</div>
                  <div class="step-text">${highlightStepKeywords(step)}</div>
                </li>
              `;
            }).join("")}
          </ol>
        </div>

        ${r.key_tips.length ? `
          <div class="detail-card tips-card">
            <div class="detail-card-head">
              <h3>✨ 本菜關鍵撇步與避坑重點</h3>
            </div>
            <ul style="margin:0;padding-left:18px;display:flex;flex-direction:column;gap:7px;font-size:14.2px">
              ${r.key_tips.map(t => `<li>${escHtml(t)}</li>`).join("")}
            </ul>
          </div>
        ` : ""}

        ${linkedTips.length ? `
          <div class="detail-card">
            <div class="detail-card-head">
              <h3>🧠 關聯底層煮食小撇步（${linkedTips.length}）</h3>
            </div>
            ${linkedTips.map(t => `
              <div class="linked-tip-item">
                <div style="margin-bottom:5px"><span class="stage-badge stage-${t.stage_order}">${escHtml(t.stage)}</span></div>
                <h4>${escHtml(t.title)}</h4>
                <p><strong>做法：</strong>${escHtml(t.technique)}</p>
                <p><strong>原理：</strong>${escHtml(t.why)}</p>
              </div>
            `).join("")}
          </div>
        ` : ""}
      </div>
    `;
  }

  function resetAllFilters() {
    state.query = "";
    state.activePreset = null;
    searchInput.value = "";
    state.rCat = "ALL";
    state.rIngs.clear();
    state.rMethod = "ALL";
    state.rScene = "ALL";
    state.tStage = 0;
    state.tApplies = "ALL";
    $("emptyTitle").textContent = "暫時搵唔到符合條件嘅內容";
    $("emptyDesc").textContent = "試吓減少幾個篩選標籤，或者換個關鍵字搜尋。";
    render();
  }

  function applyPreset(preset) {
    if (state.activePreset === preset) {
      resetAllFilters();
      return;
    }
    resetAllFilters();
    state.activePreset = preset;

    switch (preset) {
      case "deodorize":
        state.tab = "tips";
        state.tStage = 1;
        break;
      case "oiltemp":
        state.tab = "tips";
        state.tStage = 6;
        break;
      case "sauce":
        state.tab = "tips";
        state.tStage = 4;
        break;
      case "timing":
        state.tab = "tips";
        state.tStage = 5;
        break;
      case "nonstick":
        state.tab = "tips";
        state.tStage = 3;
        break;
      case "quickdish":
        state.tab = "recipes";
        state.rScene = "家常快手";
        state.rSort = "steps_asc";
        break;
      case "ricekiller":
        state.tab = "recipes";
        state.rScene = "下飯神器";
        break;
    }
    render();
  }

  function formatRecipeForChatGPT(r) {
    return [
      `# ${r.dish_name}（${r.channel_label || "老飯骨"} 做法）`,
      `- 分類：${r.category}｜技法：${r.cooking_method}`,
      `- 原片：${r.url}`,
      "",
      "## 主料與配料",
      ...r.ingredients.map(i => `- ${i}`),
      "",
      "## 調味料與碗汁",
      ...r.seasonings.map(s => `- ${s}`),
      "",
      "## 烹飪步驟",
      ...r.steps.map((s, i) => `${i + 1}. ${s}`),
      "",
      "## 關鍵撇步",
      ...r.key_tips.map(t => `- ${t}`),
    ].join("\n");
  }

  // Event Listeners
  searchInput.addEventListener("input", e => {
    state.query = e.target.value;
    state.activePreset = null;
    render();
  });

  btnClearSearch.addEventListener("click", () => {
    state.query = "";
    searchInput.value = "";
    render();
    searchInput.focus();
  });

  document.querySelectorAll(".tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      state.tab = btn.dataset.tab;
      state.activePreset = null;
      render();
    });
  });

  document.querySelectorAll(".channel-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      state.channel = btn.dataset.channel;
      render();
    });
  });

  document.querySelectorAll(".quick-pill").forEach(btn => {
    btn.addEventListener("click", () => applyPreset(btn.dataset.preset));
  });

  sortSelect.addEventListener("change", e => {
    if (state.tab === "tips") state.tSort = e.target.value;
    else state.rSort = e.target.value;
    render();
  });

  filterGroups.addEventListener("click", e => {
    const btn = e.target.closest("button");
    if (!btn) return;
    state.activePreset = null;

    if (btn.dataset.rcat !== undefined) state.rCat = btn.dataset.rcat;
    else if (btn.dataset.rmethod !== undefined) state.rMethod = btn.dataset.rmethod;
    else if (btn.dataset.rscene !== undefined) state.rScene = btn.dataset.rscene;
    else if (btn.dataset.ring !== undefined) {
      const ing = btn.dataset.ring;
      if (state.rIngs.has(ing)) state.rIngs.delete(ing);
      else state.rIngs.add(ing);
    } else if (btn.dataset.tstage !== undefined) {
      state.tStage = Number(btn.dataset.tstage);
    } else if (btn.dataset.tapplies !== undefined) {
      state.tApplies = btn.dataset.tapplies;
    }
    render();
  });

  btnResetFilters.addEventListener("click", resetAllFilters);
  $("btnEmptyReset").addEventListener("click", () => {
    if (state.tab === "favorites") state.tab = "recipes";
    resetAllFilters();
  });

  $("btnRandomDish").addEventListener("click", () => {
    const pool = state.tab === "recipes" ? getFilteredRecipes() : RECIPES;
    const list = pool.length ? pool : RECIPES;
    const pick = list[Math.floor(Math.random() * list.length)];
    openRecipeModal(pick.id);
    showToast(`🎲 為你抽中：${pick.dish_name}！`);
  });

  resultsGrid.addEventListener("click", e => {
    const favR = e.target.closest("[data-fav-recipe]");
    if (favR) {
      e.stopPropagation();
      const id = favR.dataset.favRecipe;
      if (state.favRecipes.has(id)) {
        state.favRecipes.delete(id);
        showToast("已取消收藏食譜");
      } else {
        state.favRecipes.add(id);
        showToast("⭐ 已加入我的收藏");
      }
      saveFavs();
      render();
      return;
    }

    const favT = e.target.closest("[data-fav-tip]");
    if (favT) {
      e.stopPropagation();
      const id = favT.dataset.favTip;
      if (state.favTips.has(id)) {
        state.favTips.delete(id);
        showToast("已取消收藏小撇步");
      } else {
        state.favTips.add(id);
        showToast("⭐ 已收藏小撇步");
      }
      saveFavs();
      render();
      return;
    }

    const openBtn = e.target.closest("[data-open-recipe]");
    if (openBtn) {
      openRecipeModal(openBtn.dataset.openRecipe);
    }
  });

  // Modal events
  $("btnCloseModal").addEventListener("click", closeRecipeModal);
  recipeModal.addEventListener("click", e => {
    if (e.target === recipeModal) closeRecipeModal();
  });
  document.addEventListener("keydown", e => {
    if (e.key === "Escape" && state.currentModalId) closeRecipeModal();
  });

  btnFocusMode.addEventListener("click", () => {
    state.focusMode = !state.focusMode;
    btnFocusMode.classList.toggle("active", state.focusMode);
    modalSheet.classList.toggle("focus-mode", state.focusMode);
    showToast(state.focusMode ? "👨‍🍳 已開啟大字體專注煮飯模式" : "已切回標準閱讀模式");
  });

  btnModalFav.addEventListener("click", () => {
    const id = state.currentModalId;
    if (!id) return;
    if (state.favRecipes.has(id)) {
      state.favRecipes.delete(id);
      showToast("已取消收藏");
    } else {
      state.favRecipes.add(id);
      showToast("⭐ 已加入我的收藏");
    }
    saveFavs();
    renderModalContent(RECIPE_BY_ID[id]);
    render();
  });

  btnCopyChatGPT.addEventListener("click", async () => {
    const r = RECIPE_BY_ID[state.currentModalId];
    if (!r) return;
    const text = formatRecipeForChatGPT(r);
    try {
      await navigator.clipboard.writeText(text);
      showToast("📋 已複製食譜！可以直接貼去 ChatGPT");
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      ta.remove();
      showToast("📋 已複製食譜！可以直接貼去 ChatGPT");
    }
  });

  modalBody.addEventListener("change", e => {
    const cb = e.target.closest("input[type='checkbox'][data-check-type]");
    if (!cb || !state.currentModalId) return;
    const rid = state.currentModalId;
    const type = cb.dataset.checkType;
    const idx = Number(cb.dataset.checkIdx);
    if (!state.checks[rid]) state.checks[rid] = { ing: [], seas: [], steps: [] };
    const arr = state.checks[rid][type];
    if (cb.checked && !arr.includes(idx)) arr.push(idx);
    else if (!cb.checked) state.checks[rid][type] = arr.filter(x => x !== idx);
    saveChecks();
    cb.closest(".check-item").classList.toggle("checked", cb.checked);
  });

  modalBody.addEventListener("click", e => {
    if (e.target.id === "btnResetChecks" && state.currentModalId) {
      state.checks[state.currentModalId] = { ing: [], seas: [], steps: [] };
      saveChecks();
      renderModalContent(RECIPE_BY_ID[state.currentModalId]);
      showToast("已重置備料與步驟勾選");
      return;
    }

    const stepEl = e.target.closest(".step-item[data-step-idx]");
    if (stepEl && state.currentModalId) {
      const rid = state.currentModalId;
      const idx = Number(stepEl.dataset.stepIdx);
      if (!state.checks[rid]) state.checks[rid] = { ing: [], seas: [], steps: [] };
      const arr = state.checks[rid].steps;
      if (arr.includes(idx)) state.checks[rid].steps = arr.filter(x => x !== idx);
      else arr.push(idx);
      saveChecks();
      renderModalContent(RECIPE_BY_ID[rid]);
    }
  });

  // Initial render
  render();
})();
