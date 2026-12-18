(function () {
    const KEY = 'tcm.uiPrefs';
    const IDS = ['langSelect', 'welcomeLangSelect', 'themeSelect', 'showNodesSelect', 'colorTypeSelect', 'coneActiveControl',
        'coneInactiveControl'];
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}

    function save(id, value) {
        saved[id === 'welcomeLangSelect' ? 'langSelect' : id] = value;
        try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) {}
    }

    function restore() {
        for (const id of IDS) {
            const el = document.getElementById(id);
            if (!el || saved[id] === undefined) continue;
            el.value = saved[id];
            el.dispatchEvent(new Event(el.type === 'range' ? 'input' : 'change', { bubbles: true }));
        }
        for (const type of ['input', 'change']) {
            document.addEventListener(type, e => {
                if (e.target && IDS.includes(e.target.id)) save(e.target.id, e.target.value);
            }, true);
        }
    }

    if (document.readyState === 'complete') restore();
    else window.addEventListener('load', restore);
})();
