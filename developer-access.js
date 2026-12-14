// 湯間庭町 / 開発機能の公開環境ゲート
// Staging は常時ON。ローカル確認は ?dev=1 で有効。本番は常にOFF。
(function () {
    var params = new URLSearchParams(window.location.search || "");
    var path = window.location.pathname || "";
    var isStaging =
        path === "/yumaniwa-town-staging" ||
        path.indexOf("/yumaniwa-town-staging/") === 0;

    var local = ["localhost", "127.0.0.1", "[::1]"].includes(window.location.hostname);
    var productionPath = path === "/yumaniwa-town" || path.indexOf("/yumaniwa-town/") === 0;
    var enabled = isStaging || (local && !productionPath && params.get("dev") === "1");
    var entry = document.getElementById("btn-debug-toggle");
    if (entry) entry.hidden = !enabled;

    if (typeof DEV_MODE_ENABLED !== "undefined") {
        DEV_MODE_ENABLED = enabled;
    }

    if (!enabled || typeof window.getTriggerFormValues !== 'function') return;

    function sanitizeSceneId(value) {
        var id = String(value || 'scene')
            .replace(/_map$/i, '')
            .replace(/[^A-Za-z0-9_]+/g, '_')
            .replace(/^_+|_+$/g, '');
        return id || 'scene';
    }

    function triggerIdExists(id) {
        var needle = String(id || '');
        if (!needle) return false;

        if (Array.isArray(window.triggers)) {
            for (var i = 0; i < window.triggers.length; i++) {
                var trigger = window.triggers[i];
                if (trigger && String(trigger.id || '') === needle) return true;
            }
        }

        return false;
    }

    function makeAutoTriggerId() {
        var base = sanitizeSceneId(window.currentScene) + '_trigger';
        var index = 1;
        var candidate = base + '_' + index;

        while (triggerIdExists(candidate)) {
            index += 1;
            candidate = base + '_' + index;
        }
        return candidate;
    }

    var baseGetTriggerFormValues = window.getTriggerFormValues;
    window.getTriggerFormValues = function () {
        var values = baseGetTriggerFormValues.apply(this, arguments) || {};
        var id = String(values.id || '').trim();
        var isCreating =
            typeof window.editingTriggerIndex !== 'number' ||
            window.editingTriggerIndex < 0;

        if (
            isCreating &&
            (!id || id === 'new_trigger' || triggerIdExists(id))
        ) {
            id = makeAutoTriggerId();
            values.id = id;

            var idInput = document.getElementById('trigger-id');
            if (idInput) idInput.value = id;
        }

        return values;
    };

    function prepareIdField() {
        var input = document.getElementById('trigger-id');
        if (!input) return;
        if (input.value === 'new_trigger') input.value = '';
        input.placeholder = '自動';
        input.autocomplete = 'off';
    }

    prepareIdField();
    window.addEventListener('load', prepareIdField);
})();
