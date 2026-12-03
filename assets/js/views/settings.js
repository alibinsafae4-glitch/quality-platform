/* الإعدادات والمرجعية */
(function (K) {
  'use strict';
  var U = K.U, UI = K.UI, C = K.C, M = K.M, App = K.App;
  var V = { tab: 'general' };

  function canEdit() { return App.can('settings'); }
  function canCustomize() { return App.canCustomize(); }

  function uniqueCoveredAreas(branches) {
    if (!Array.isArray(branches)) return [];
    var unique = {};
    branches.forEach(function (branch) {
      var area = (branch && (branch.governorate || branch.city) || '').trim();
      if (area) unique[area] = true;
    });
    return Object.keys(unique);
  }

  function appearanceValues() {
    return Object.assign({}, App.appearanceDefaults, K.Store.data.settings.appearance || {});
  }

  function tabAppearance() {
    var a = appearanceValues();
    var fontOptions = [
      { value: 'Cairo', label: 'Cairo' },
      { value: 'Segoe UI', label: 'Segoe UI' },
      { value: 'Tahoma', label: 'Tahoma' },
      { value: 'Arial', label: 'Arial' }
    ];
    var html = '<div class="card"><div class="card-head"><h3>ألوان المنصة والخانات</h3></div><div class="card-body">' +
      '<form id="appearanceForm"><div class="form-grid">' +
      UI.field('اللون الرئيسي للأزرار والعناصر', UI.input('primary', a.primary, { type: 'color' })) +
      UI.field('اللون الثانوي', UI.input('secondary', a.secondary, { type: 'color' })) +
      UI.field('لون التمييز', UI.input('accent', a.accent, { type: 'color' })) +
      UI.field('خلفية المنصة', UI.input('background', a.background, { type: 'color' })) +
      UI.field('خلفية البطاقات', UI.input('surface', a.surface, { type: 'color' })) +
      UI.field('خلفية الخانات', UI.input('field', a.field, { type: 'color' })) +
      UI.field('خلفية عناوين الجداول', UI.input('tableHead', a.tableHead, { type: 'color' })) +
      UI.field('لون النصوص', UI.input('text', a.text, { type: 'color' })) +
      UI.field('لون النصوص التوضيحية', UI.input('muted', a.muted, { type: 'color' })) +
      UI.field('لون العناوين', UI.input('heading', a.heading, { type: 'color' })) +
      UI.field('لون الفقرات', UI.input('paragraph', a.paragraph, { type: 'color' })) +
      UI.field('لون الحدود', UI.input('border', a.border, { type: 'color' })) +
      UI.field('نوع الخط', UI.select('font', fontOptions, a.font)) +
      UI.field('حجم النص الأساسي (px)', UI.input('bodySize', a.bodySize, { type: 'number', min: 12, max: 20, step: 1 })) +
      UI.field('حجم عنوان الصفحة (px)', UI.input('titleSize', a.titleSize, { type: 'number', min: 16, max: 36, step: 1 })) +
      UI.field('حجم عنوان الشريط العلوي (px)', UI.input('topbarSize', a.topbarSize, { type: 'number', min: 12, max: 30, step: 1 })) +
      UI.field('حجم عناوين الفقرات (px)', UI.input('sectionSize', a.sectionSize, { type: 'number', min: 12, max: 26, step: 1 })) +
      '</div><div class="tools mt-2"><button type="button" class="btn btn-primary" id="appearanceSave">' + UI.icon('check') + ' حفظ المظهر</button>' +
      '<button type="button" class="btn btn-outline" id="appearanceReset">استعادة الإعدادات الافتراضية</button></div></form>' +
      '<div class="small muted mt-2">تُعرض تغييرات الألوان والخطوط مباشرة للمعاينة، ولا تُحفظ إلا بعد الضغط على «حفظ المظهر».</div></div></div>';
    html += '<div class="card mt-2"><div class="card-head"><h3>تحرير عناوين وفقرات المنصة</h3></div><div class="card-body">' +
      '<p class="small muted">فعّل وضع التحرير، ثم انقر عنوانًا أو فقرة نصية في أي صفحة لتعديلها. يُحفظ كل نص عند الانتقال خارجه، ويظهر التعديل لجميع مستخدمي المنصة.</p>' +
      '<button type="button" class="btn ' + (App.state.copyEditMode ? 'btn-danger' : 'btn-outline') + '" id="toggleCopyEdit">' +
      (App.state.copyEditMode ? 'إيقاف تحرير النصوص' : 'تفعيل تحرير النصوص') + '</button>' +
      '</div></div>';
    return html;
  }

  function readAppearanceForm(root) {
    var f = UI.formValues(root.querySelector('#appearanceForm'));
    var limits = { bodySize: [12, 20], titleSize: [16, 36], topbarSize: [12, 30], sectionSize: [12, 26] };
    Object.keys(limits).forEach(function (key) {
      var value = Number(f[key]) || App.appearanceDefaults[key];
      f[key] = Math.max(limits[key][0], Math.min(limits[key][1], value));
    });
    return f;
  }

  function orderKey(row, index) {
    var keyAttributes = ['data-bredit', 'data-uredit', 'data-rdel', 'data-atm-edit', 'data-atm-del'];
    for (var i = 0; i < keyAttributes.length; i++) {
      var control = row.querySelector('[' + keyAttributes[i] + ']');
      if (control) return keyAttributes[i] + ':' + control.getAttribute(keyAttributes[i]);
    }
    var firstCell = row.cells && row.cells.length ? row.cells[0].textContent.trim() : '';
    return firstCell || 'row:' + index;
  }

  function saveTableOrder(table) {
    var scope = table.getAttribute('data-settings-order-scope');
    var rows = Array.prototype.slice.call(table.tBodies[0].rows).filter(function (row) { return row.getAttribute('data-settings-order-key'); });
    K.Store.data.settings.rowOrders = K.Store.data.settings.rowOrders || {};
    K.Store.data.settings.rowOrders[scope] = rows.map(function (row) { return row.getAttribute('data-settings-order-key'); });
    K.Store.save();
    UI.toast('تم حفظ ترتيب الصفوف');
  }

  function attachTableOrdering(root) {
    if (!canCustomize()) return;
    root.querySelectorAll('table.tbl').forEach(function (table, tableIndex) {
      if (!table.tBodies.length) return;
      var scope = 'settings:' + V.tab + ':table:' + tableIndex;
      table.setAttribute('data-settings-order-scope', scope);
      var header = table.tHead && table.tHead.rows.length ? table.tHead.rows[0] : null;
      if (header && !header.querySelector('.settings-order-cell')) {
        var th = document.createElement('th');
        th.className = 'settings-order-cell';
        th.textContent = 'الترتيب';
        header.insertBefore(th, header.firstChild);
      }
      var rows = Array.prototype.slice.call(table.tBodies[0].rows).filter(function (row) {
        return !(row.cells.length === 1 && row.cells[0].hasAttribute('colspan'));
      });
      rows.forEach(function (row, index) { row.setAttribute('data-settings-order-key', orderKey(row, index)); });
      var saved = K.Store.data.settings.rowOrders && K.Store.data.settings.rowOrders[scope];
      if (Array.isArray(saved) && saved.length) {
        rows.sort(function (a, b) {
          var ai = saved.indexOf(a.getAttribute('data-settings-order-key'));
          var bi = saved.indexOf(b.getAttribute('data-settings-order-key'));
          if (ai < 0 && bi < 0) return 0;
          if (ai < 0) return 1;
          if (bi < 0) return -1;
          return ai - bi;
        }).forEach(function (row) { table.tBodies[0].appendChild(row); });
      }
      rows.forEach(function (row) {
        row.classList.add('settings-order-row');
        var td = document.createElement('td');
        td.className = 'settings-order-cell';
        td.innerHTML = '<div class="settings-order-tools"><button type="button" class="btn btn-ghost btn-xs" data-order-move="up" aria-label="تحريك الصف إلى أعلى">↑</button>' +
          '<button type="button" class="btn btn-ghost btn-xs" data-order-move="down" aria-label="تحريك الصف إلى أسفل">↓</button></div>';
        row.insertBefore(td, row.firstChild);
        td.querySelectorAll('[data-order-move]').forEach(function (button) {
          button.addEventListener('click', function () {
            var other = button.getAttribute('data-order-move') === 'up' ? row.previousElementSibling : row.nextElementSibling;
            if (!other || other.parentNode !== row.parentNode) return;
            if (button.getAttribute('data-order-move') === 'up') row.parentNode.insertBefore(row, other);
            else row.parentNode.insertBefore(other, row);
            saveTableOrder(table);
            updateOrderButtons(table);
          });
        });
      });
      updateOrderButtons(table);
    });
  }

  function updateOrderButtons(table) {
    if (!table.tBodies.length) return;
    var rows = Array.prototype.slice.call(table.tBodies[0].rows).filter(function (row) { return row.classList.contains('settings-order-row'); });
    rows.forEach(function (row, index) {
      var buttons = row.querySelectorAll('[data-order-move]');
      if (buttons.length === 2) {
        buttons[0].disabled = index === 0;
        buttons[1].disabled = index === rows.length - 1;
      }
    });
  }

  function tabGeneral() {
    var s = K.Store.data.settings;
    var dis = canEdit() ? '' : ' disabled';
    var html = '<div class="grid grid-main">';
    html += '<div class="card"><div class="card-head"><h3>بيانات البنك والإدارة</h3></div><div class="card-body">' +
      '<form id="setGeneral"><div class="form-grid">' +
      UI.field('اسم البنك', UI.input('bankName', s.bankName, { attrs: dis }), { span: true }) +
      UI.field('الاسم المختصر', UI.input('shortName', s.shortName, { attrs: dis })) +
      UI.field('الإدارة العامة', UI.input('unit', s.unit, { attrs: dis })) +
      UI.field('الإدارة المسؤولة', UI.input('dept', s.dept, { attrs: dis })) +
      UI.field('شعار البنك اللفظي', UI.input('slogan', s.slogan, { attrs: dis })) +
      '</div>' +
      '<div class="field mt-2"><label>سياسة الجودة المعتمدة</label>' +
      UI.textarea('policy', s.policy, { rows: 6 }) + '</div>' +
      '<div class="form-grid mt-2">' +
      UI.field('تاريخ آخر مراجعة للنظام', UI.input('lastReview', s.lastReview, { type: 'date', attrs: dis })) +
      UI.field('تاريخ المراجعة القادمة (كل 6 أشهر)', UI.input('nextReview', s.nextReview, { type: 'date', attrs: dis })) +
      '</div>' +
      (canEdit() ? '<div class="mt-2" style="display:flex;gap:8px"><button class="btn btn-primary" id="btnSaveGeneral">' + UI.icon('check') + ' حفظ الإعدادات</button></div>' :
        '<div class="note-box mt-2 small">لديك صلاحية اطلاع فقط — تعديل الإعدادات متاح لمدير النظام ومسؤول الجودة.</div>') +
      '</form></div></div>';

    html += '<div class="card"><div class="card-head"><h3>هوية المنصة</h3></div><div class="card-body">' +
      '<div style="display:flex;gap:14px;align-items:center;flex-wrap:wrap;background:linear-gradient(150deg,#1f286d,#171f52);border-radius:14px;padding:16px;color:#fff">' +
      '<div class="brand-plaque" style="width:150px"><img src="' + UI.asset('img/cac-logo.png') + '" alt="كاك بنك"></div>' +
      '<div><div style="font-weight:800;font-size:14px">' + UI.esc(s.bankName) + '</div>' +
      '<div style="font-size:11.5px;color:rgba(255,255,255,.65)">' + UI.esc(s.unit) + ' · ' + UI.esc(s.dept) + '</div>' +
      '<div style="font-size:11px;color:#e6c05f;margin-top:2px">«' + UI.esc(s.slogan) + '»</div></div></div>' +
      '<div class="mt-2 small muted">اسم الإدارة المسؤولة عن النظام: <b>' + UI.esc(s.dept) + '</b> — مسؤولة عن تنفيذ النظام وجمع البيانات وإعداد التقارير.</div>' +
      '<div class="note-box mt-2 small">' + UI.icon('shield') + ' تُحفظ البيانات محليًا في متصفح هذا الجهاز. للاستخدام المؤسسي متعدد المستخدمين يُنصح بتشغيل المنصة على خادم داخلي مع ربطها بقاعدة بيانات البنك.</div>' +
      '</div></div>';
    html += '</div>';
    return html;
  }

  function tabTargets() {
    var t = K.Store.data.settings.targets || {};
    var dis = canEdit() ? '' : ' disabled';
    var html = '<div class="card"><div class="card-head"><h3>مستهدفات مؤشرات الأداء</h3><div class="tools"><span class="small muted">تُستخدم في التقارير ولوحة المؤشرات</span></div></div><div class="card-body">' +
      '<form id="setTargets"><div class="form-grid">' +
      UI.field('رضا العملاء (%)', UI.input('satisfaction', t.satisfaction, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('درجة التفتيش (%)', UI.input('inspection', t.inspection, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('نسبة حل الشكاوى (%)', UI.input('resolution', t.resolution, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('زمن حل الشكوى (يوم)', UI.input('resolutionTime', t.resolutionTime, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('نسبة الأخطاء (%)', UI.input('errors', t.errors, { type: 'number', step: '0.01', attrs: dis })) +
      UI.field('زمن الانتظار (دقيقة)', UI.input('wait', t.wait, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('الالتزام بالوقت (%)', UI.input('ontime', t.ontime, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('نسبة إغلاق الملاحظات (%)', UI.input('closure', t.closure, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('نسبة التدريب (%)', UI.input('training', t.training, { type: 'number', step: '0.1', attrs: dis })) +
      UI.field('توافر الأنظمة (%)', UI.input('availability', t.availability, { type: 'number', step: '0.01', attrs: dis })) +
      '</div>' +
      (canEdit() ? '<div class="mt-2"><button class="btn btn-primary" id="btnSaveTargets">' + UI.icon('check') + ' حفظ المستهدفات</button></div>' : '') +
      '</form></div></div>';

    html += '<div class="card mt-2"><div class="card-head"><h3>تعريف المؤشرات وطرق حسابها</h3></div>' +
      '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>المؤشر</th><th>طريقة الحساب</th><th>الهدف</th><th>المصدر</th><th>النوع</th></tr></thead><tbody>' +
      C.KPIS.map(function (d) {
        return '<tr><td><b>' + UI.esc(d.name) + '</b></td><td class="wrap sub" style="min-width:240px">' + UI.esc(d.calc) + '</td>' +
          '<td class="num">' + (d.unit === '%' ? UI.pct(t[d.id] !== undefined ? t[d.id] : d.target, 1) : UI.n(t[d.id] !== undefined ? t[d.id] : d.target) + ' ' + d.unit) + '</td>' +
          '<td class="sub">' + UI.esc(d.source) + '</td>' +
          '<td>' + UI.badge(d.auto ? 'آلي' : 'إدخال يدوي', d.auto ? 'b-green' : 'b-gray') + '</td></tr>';
      }).join('') + '</tbody></table></div></div>';

    html += '<div class="card mt-2"><div class="card-head"><h3>مؤشرات نجاح النظام</h3></div><div class="card-body"><div class="pill-list">' +
      C.SUCCESS.map(function (s) { return '<span class="chip" style="cursor:default">' + UI.icon('check') + UI.esc(s) + '</span>'; }).join('') +
      '</div></div></div>';
    return html;
  }

  function tabOrg() {
    var db = K.Store.data;
    var dis = canEdit();
    var html = '<div class="card"><div class="card-head"><h3>الفروع والإدارات</h3><div class="tools">' +
      (dis ? '<button class="btn btn-primary btn-sm" id="brNew">' + UI.icon('plus') + ' إضافة</button>' +
        '<button class="btn btn-outline btn-sm" id="brExport">' + UI.icon('download') + ' تصدير CSV</button>' +
        '<label class="btn btn-outline btn-sm" style="cursor:pointer">' + UI.icon('upload') + ' استيراد CSV<input type="file" id="brImport" accept=".csv,text/csv" style="display:none"></label>' : '') + '</div></div>' +
      '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>م</th><th>الاسم</th><th>المحافظة / المدينة</th><th>العنوان</th><th>هاتف الجهة / البريد</th><th>المدير / الجوال / البريد</th><th>النوع</th><th></th></tr></thead><tbody>';
    db.branches.forEach(function (b) {
      html += '<tr><td class="num">' + UI.esc(b.code) + '</td><td><b>' + UI.esc(b.name) + '</b></td>' +
        '<td class="sub">' + UI.esc(b.governorate || b.city) + (b.city && b.city !== b.governorate ? ' / ' + UI.esc(b.city) : '') + '</td>' +
        '<td class="sub wrap">' + UI.esc(b.address || '—') + '</td><td class="sub wrap">' + UI.esc(b.phone || '—') +
        (b.email ? '<br><span class="ltr">' + UI.esc(b.email) + '</span>' : '') + '</td>' +
        '<td class="sub">' + UI.esc(b.manager || 'غير مسجل') +
        (b.managerPhone ? '<br><span class="ltr">' + UI.esc(b.managerPhone) + '</span>' : '') +
        (b.managerEmail ? '<br><span class="ltr">' + UI.esc(b.managerEmail) + '</span>' : '') +
        '</td><td>' + UI.badge(b.type, b.type === 'إدارة عامة' ? 'b-gold' : 'b-teal') + '</td>' +
        '<td><div class="row-actions">' + (dis ? '<button class="btn btn-ghost btn-xs" data-bredit="' + b.id + '">' + UI.icon('edit') + '</button>' +
          '<button class="btn btn-ghost btn-xs" data-brdel="' + b.id + '">' + UI.icon('trash') + '</button>' : '') + '</div></td></tr>';
    });
    html += '</tbody></table></div></div>';

    html += '<div class="card mt-2"><div class="card-head"><h3>المستخدمون والصلاحيات</h3><div class="tools">' +
      (dis ? '<button class="btn btn-primary btn-sm" id="usrNew">' + UI.icon('plus') + ' مستخدم</button>' : '') + '</div></div>' +
      '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الدور</th><th>الفرع</th><th>المسمى</th><th></th></tr></thead><tbody>';
    db.users.forEach(function (u) {
      html += '<tr><td><b>' + UI.esc(u.name) + '</b></td><td class="sub mono">' + UI.esc(u.username) + '</td>' +
        '<td>' + UI.badge(C.ROLES[u.role] || u.role, u.role === 'admin' ? 'b-gold' : u.role === 'quality' ? 'b-green' : 'b-gray') + '</td>' +
        '<td class="sub">' + UI.esc(UI.branchName(u.branchId)) + '</td><td class="sub">' + UI.esc(u.title || '') + '</td>' +
        '<td><div class="row-actions">' + (dis ? '<button class="btn btn-ghost btn-xs" data-uredit="' + u.id + '">' + UI.icon('edit') + '</button>' +
          (u.username !== 'admin' ? '<button class="btn btn-ghost btn-xs" data-rdel="' + u.id + '">' + UI.icon('trash') + '</button>' : '') : '') + '</div></td></tr>';
    });
    html += '</tbody></table></div></div>';

    html += '<div class="card mt-2"><div class="card-head"><h3>الأدوار والصلاحيات</h3></div><div class="card-body"><div class="table-wrap"><table class="tbl">' +
      '<thead><tr><th>الدور</th><th>الاطلاع</th><th>تسجيل الشكاوى</th><th>إدارة الجودة والتقييم</th><th>الاجتماعات</th><th>الإعدادات</th></tr></thead><tbody>' +
      [['admin', 1, 1, 1, 1, 1], ['quality', 1, 1, 1, 1, 1], ['committee', 1, 0, 0, 1, 0], ['branch', 1, 1, 0, 0, 0], ['viewer', 1, 0, 0, 0, 0]].map(function (r) {
        return '<tr><td><b>' + C.ROLES[r[0]] + '</b></td>' + r.slice(1).map(function (v) {
          return '<td>' + (v ? '<span class="badge b-green">مسموح</span>' : '<span class="badge b-gray">—</span>') + '</td>';
        }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>' +
      '<div class="note-box mt-2 small">مدير الفرع يرى بيانات فرعه فقط ويستطيع تسجيل الشكاوى ومتابعتها. عضو لجنة الجودة يطّلع على كل البيانات ويدير الاجتماعات دون تعديل سجلات الجودة.</div>' +
      '</div></div>';
    return html;
  }

  function tabGovernance() {
    var html = '<div class="note-box gold mb-2"><b>إيضاح مرجعي مهم:</b> محتوى هذا القسم والأطر التوجيهية المضافة إلى المنصة مرجع عملي للمساعدة في التنظيم والقياس، وليست سياسة معتمدة أو متطلبًا رقابيًا ملزمًا. لا تُعدّل الأوزان أو حدود التصعيد أو آجال SLA أو الدرجات أو متطلبات الأمن والتكامل أو الحوكمة قبل اعتماد رسمي والتحقق من الاختصاص المصرفي والرقابي.</div>' +
      '<div class="card"><div class="card-head"><h3>الجهات المسؤولة والمسؤوليات</h3></div>' +
      '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>الجهة</th><th>المسؤولية</th></tr></thead><tbody>' +
      C.GOVERNANCE.map(function (g) { return '<tr><td><b>' + UI.esc(g.entity) + '</b></td><td class="wrap" style="min-width:320px">' + UI.esc(g.duty) + '</td></tr>'; }).join('') +
      '</tbody></table></div></div>';

    html += '<div class="grid grid-2 mt-2">';
    html += '<div class="card"><div class="card-head"><h3>خطة التنفيذ الزمنية</h3></div><div class="card-body" style="padding-top:8px">' +
      C.PLAN.map(function (p, i) {
        return '<div style="display:flex;gap:12px;padding:9px 0;border-bottom:1px solid var(--line-2)">' +
          '<div class="avatar" style="width:28px;height:28px;font-size:11px;background:linear-gradient(150deg,#e4efe9,#d3e5dc);color:#20503f">' + (i + 1) + '</div>' +
          '<div style="flex:1"><div class="small strong">' + UI.esc(p.phase) + ' <span class="tiny muted">(' + UI.esc(p.duration) + ')</span></div>' +
          '<div class="tiny" style="color:#4a6157">' + UI.esc(p.task) + '</div></div></div>';
      }).join('') + '</div></div>';

    html += '<div class="card"><div class="card-head"><h3>معايير الجودة المعتمدة</h3></div><div class="card-body" style="padding-top:12px">' +
      [['جودة خدمة العملاء', ['الاستقبال الجيد للعميل', 'سرعة الاستجابة', 'توضيح الخدمات والمتطلبات', 'التعامل باحترام وسرية', 'عدم ترك العميل دون متابعة', 'تقديم بدائل عند تعذر تنفيذ الخدمة', 'معالجة الشكاوى في الوقت المحدد']],
        ['جودة العمليات المصرفية', ['دقة البيانات المدخلة', 'اكتمال المستندات', 'الالتزام بالصلاحيات', 'مراجعة المعاملة قبل الاعتماد', 'عدم وجود تأخير غير مبرر', 'حفظ سجلات العمليات', 'تصحيح الأخطاء فور اكتشافها']],
        ['جودة الامتثال', ['الالتزام بالتعليمات المصرفية', 'تطبيق إجراءات مكافحة غسل الأموال', 'التحقق من هوية العميل', 'حفظ المستندات المطلوبة', 'عدم تجاوز الصلاحيات', 'الإبلاغ عن الحالات المشبوهة']],
        ['أمن المعلومات', ['حماية كلمات المرور', 'عدم مشاركة بيانات الدخول', 'قفل الشاشة عند مغادرة الجهاز', 'عدم الإفصاح عن بيانات العملاء', 'الإبلاغ عن محاولات الاختراق أو الأعطال', 'الالتزام بسياسات النسخ الاحتياطي']]
      ].map(function (g) {
        return '<div style="margin-bottom:12px"><div class="small strong" style="color:var(--green-800);margin-bottom:5px">' + UI.esc(g[0]) + '</div>' +
          '<div class="pill-list">' + g[1].map(function (x) { return '<span class="chip" style="cursor:default;font-weight:400">' + UI.esc(x) + '</span>'; }).join('') + '</div></div>';
      }).join('') + '</div></div>';
    html += '</div>';

    /* التحفيز والمساءلة */
    var inc = [
      ['منح شهادات تقدير للموظفين المتميزين', 'award'],
      ['ربط نتائج الجودة بتقييم الأداء السنوي', 'target'],
      ['تكريم الفروع ذات الأداء الأفضل', 'star'],
      ['تنبيه المسؤولين عند تكرار الملاحظات', 'bell'],
      ['إجراء تحقيق عند وجود مخالفة جسيمة', 'shield'],
      ['تحميل المسؤولين مهلة واضحة لمعالجة الملاحظات', 'clock']
    ];
    var top = K.M.ranking(U.addDays(U.todayISO(), -89), U.todayISO()).slice(0, 3);
    html += '<div class="card mt-2"><div class="card-head"><h3>التحفيز والمساءلة</h3>' +
      '<div class="tools"><span class="small muted">أداة تطوير ودعم — لا أداة عقاب</span></div></div><div class="card-body">' +
      '<div class="grid grid-2" style="gap:14px"><div>' + inc.map(function (x) {
        return '<div style="display:flex;gap:10px;align-items:flex-start;padding:7px 0;border-bottom:1px solid var(--line-2)">' +
          '<span style="color:var(--gold);margin-top:2px">' + UI.icon(x[1]) + '</span><span class="small">' + UI.esc(x[0]) + '</span></div>';
      }).join('') + '</div>' +
      '<div><div class="small strong" style="margin-bottom:8px;color:var(--green-800)">الفروع المتميزة (آخر 90 يومًا)</div>' +
      (top.length ? top.map(function (x, i) {
        return '<div style="display:flex;align-items:center;gap:10px;padding:8px 10px;border:1px solid var(--line-2);border-radius:10px;margin-bottom:7px">' +
          '<span class="badge ' + (i === 0 ? 'b-gold' : 'b-gray') + '">' + (i + 1) + '</span>' +
          '<span class="small strong" style="flex:1">' + UI.esc(x.branch.name) + '</span>' +
          '<span class="small num">' + UI.n(x.score, 1) + '</span>' +
          (i === 0 ? '<span class="badge b-gold">' + UI.icon('award') + ' متميز</span>' : '') + '</div>';
      }).join('') : '<div class="note-box small">لا توجد بيانات كافية.</div>') +
      '<div class="note-box gold small mt-2">تُستخدم النتائج للتحفيز والتطوير وربط الأداء السنوي، مع تنبيه المسؤولين عند تكرار الملاحظات وفتح تحقيق عند المخالفات الجسيمة فقط.</div>' +
      '</div></div></div></div>';
    return html;
  }

  function tabBackup() {
    var db = K.Store.data;
    var size = 0;
    try { size = Math.round(JSON.stringify(db).length / 1024); } catch (e) { }
    var html = '<div class="grid grid-2">';
    html += '<div class="card"><div class="card-head"><h3>النسخ الاحتياطي والاستعادة</h3></div><div class="card-body">' +
      '<p class="small muted">تصدير كامل لقاعدة بيانات المنصة (شكاوى، ملاحظات، تقييمات، تفتيش، استبيانات، تدريب، اجتماعات، إعدادات) بصيغة JSON، واستعادتها على أي جهاز.</p>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:12px">' +
      '<button class="btn btn-primary" id="btnBackup">' + UI.icon('download') + ' تنزيل نسخة احتياطية</button>' +
      '<label class="btn btn-outline" style="cursor:pointer">' + UI.icon('upload') + ' استعادة من ملف<input type="file" id="fileImport" accept=".json,application/json" style="display:none"></label>' +
      '</div>' +
      '<div class="note-box mt-2 small">حجم البيانات الحالي: <b>' + UI.n(size) + ' كيلوبايت</b> · عدد السجلات: ' + UI.n(db.complaints.length + db.findings.length + db.evaluations.length + db.inspections.length + db.surveys.length) + ' سجل.</div>' +
      '<hr class="sep"><div class="small strong" style="color:var(--red)">منطقة الخطر</div>' +
      '<p class="small muted">إعادة التهيئة تحذف كل البيانات الحالية وتعيد البيانات التجريبية الافتراضية.</p>' +
      '<button class="btn btn-danger" id="btnReset">' + UI.icon('refresh') + ' إعادة تهيئة البيانات</button>' +
      '</div></div>';

    html += '<div class="card"><div class="card-head"><h3>معلومات النظام</h3></div><div class="card-body">' +
      '<dl class="kv">' +
      '<dt>اسم النظام</dt><dd>منصة الجودة</dd>' +
      '<dt>الجهة</dt><dd>' + UI.esc(db.settings.bankName) + '</dd>' +
      '<dt>الإدارة</dt><dd>' + UI.esc(db.settings.dept) + '</dd>' +
      '<dt>الإصدار</dt><dd>1.0</dd>' +
      '<dt>تاريخ التهيئة</dt><dd>' + (db.createdAt ? U.fmtDate(db.createdAt.slice(0, 10)) : '—') + '</dd>' +
      '<dt>نمط التخزين</dt><dd>' + (K.Store.persistent ? 'قاعدة بيانات SQLite مشتركة على الخادم' : 'تخزين مؤقت — تعذّر الاتصال بقاعدة البيانات') + '</dd>' +
      '<dt>عدد الفروع</dt><dd>' + db.branches.length + '</dd>' +
      '<dt>عدد المستخدمين</dt><dd>' + db.users.length + '</dd>' +
      '</dl>' +
      '<div class="note-box gold mt-2 small">للنشر المؤسسي: تُستضاف المنصة على خادم داخلي (Intranet) مع HTTPS، وتُربط بأنظمة الفروع (Core Banking) لتغذية مؤشرات المعاملات والعملاء آليًا، مع نسخ احتياطي دوري وصلاحيات مركزية.</div>' +
      '</div></div>';
    html += '</div>';
    return html;
  }

  function tabNetwork() {
    var db = K.Store.data;
    var atms = Array.isArray(db.atms) ? db.atms : [];
    var branches = Array.isArray(db.branches) ? db.branches : [];
    var coveredAreas = uniqueCoveredAreas(branches);
    var byBranch = branches.map(function (b) {
      var count = atms.filter(function (a) { return a.branchId === b.id; }).length;
      return { branch: b, count: count };
    }).sort(function (a, b) { return b.count - a.count; });
    var html = '<div class="stats">';
    html += UI.kpiCard({ label: 'الفروع المسجلة', icon: 'building', value: UI.n(branches.length), unit: 'فرعًا', foot: '<span>بيانات من ملف الفروع المعتمد</span>', progress: 100 });
    html += UI.kpiCard({ label: 'الصرافات المسجلة', icon: 'shield', value: UI.n(atms.length), unit: 'صرافًا', foot: '<span>الأكواد والإحداثيات من الملف</span>', progress: atms.length ? 100 : 0 });
    html += UI.kpiCard({ label: 'محافظات مغطاة', icon: 'grid', value: UI.n(coveredAreas.length), unit: 'محافظة', foot: '<span>حسب سجل الفروع</span>', progress: 100 });
    html += '</div>';
    html += '<div class="card mt-2"><div class="card-head"><h3>الصرافات الآلية المسجلة</h3><div class="tools">' +
      '<span class="small muted">حالة التشغيل غير متاحة في الملف المصدر</span>' +
      (canEdit() ? '<button class="btn btn-primary btn-sm" id="atmNew">' + UI.icon('plus') + ' صراف آلي</button>' +
        '<button class="btn btn-outline btn-sm" id="atmExport">' + UI.icon('download') + ' تصدير CSV</button>' +
        '<label class="btn btn-outline btn-sm" style="cursor:pointer">' + UI.icon('upload') + ' استيراد CSV<input type="file" id="atmImport" accept=".csv,text/csv" style="display:none"></label>' : '') +
      '</div></div>';
    html += '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>الكود</th><th>المنطقة</th><th>الفرع المرتبط</th><th>الموقع</th><th>خط العرض</th><th>خط الطول</th><th>الحالة</th></tr></thead><tbody>';
    if (!atms.length) html += UI.tableEmptyRow(7, 'لا توجد صرافات مسجلة');
    atms.forEach(function (a) {
      var branch = db.branches.filter(function (b) { return b.id === a.branchId; })[0];
      html += '<tr><td class="num"><b>' + UI.esc(a.code) + '</b></td><td>' + UI.esc(a.area) + '</td>' +
        '<td>' + UI.esc(branch ? branch.name : 'غير مرتبط') + '</td><td class="wrap sub">' + UI.esc(a.address) + '</td>' +
        '<td class="ltr">' + UI.n(a.latitude, 6) + '</td><td class="ltr">' + UI.n(a.longitude, 6) + '</td>' +
        '<td>' + UI.badge(a.status || 'غير مصنف', 'b-gray') +
        (canEdit() ? ' <span class="row-actions" style="display:inline-flex"><button class="btn btn-ghost btn-xs" data-atm-edit="' + a.id + '">' + UI.icon('edit') + '</button>' +
          '<button class="btn btn-ghost btn-xs" data-atm-del="' + a.id + '">' + UI.icon('trash') + '</button></span>' : '') + '</td></tr>';
    });
    html += '</tbody></table></div></div>';
    html += '<div class="card mt-2"><div class="card-head"><h3>توزيع الصرافات حسب الفرع</h3></div><div class="card-body">';
    html += byBranch.map(function (x) { return '<div style="display:flex;align-items:center;gap:10px;padding:6px 0;border-bottom:1px solid var(--line-2)"><span class="small" style="flex:1">' + UI.esc(x.branch.name) + '</span><b class="num">' + x.count + '</b></div>'; }).join('');
    html += '</div></div>';
    html += '<div class="note-box gold mt-2 small">لا يتم افتراض حالة تشغيل الصراف الآلي من الموقع والإحداثيات. لإطلاق مراقبة تشغيلية يلزم استيراد الحالة، وتاريخ آخر فحص، توافر النقد، وجهة الصيانة.</div>';
    return html;
  }

  K.views.settings = {
    roles: ['admin', 'quality', 'committee', 'branch', 'viewer'],
    setTab: function (tab) {
      if (['general', 'targets', 'org', 'network', 'governance', 'backup', 'appearance'].indexOf(tab) > -1) V.tab = tab;
    },
    render: function () {
      var tabs = [['general', 'البيانات والسياسة'], ['targets', 'المؤشرات والمستهدفات'], ['org', 'المستخدمون'], ['network', 'الفروع والصرافات'], ['governance', 'الحوكمة والمرجعية'], ['backup', 'النسخ الاحتياطي']];
      if (canCustomize()) tabs.push(['appearance', 'تخصيص المنصة']);
      var html = '<div class="page-head"><div><h1>الإعدادات والمرجعية</h1>' +
        '<div class="desc">بيانات البنك وسياسة الجودة والمستهدفات، وإدارة الفروع والمستخدمين، والمرجعية الكاملة للنظام.</div></div>' +
        '<div class="actions">' + (canEdit() ? UI.badge('صلاحية تعديل كاملة', 'b-green', true) : UI.badge('اطلاع فقط', 'b-gray', true)) + '</div></div>';
      html += '<div class="tabs" id="setTabs">' + tabs.map(function (t) {
        return '<button data-tab="' + t[0] + '" class="' + (V.tab === t[0] ? 'active' : '') + '">' + t[1] + '</button>';
      }).join('') + '</div>';
      var body = V.tab === 'targets' ? tabTargets() : V.tab === 'org' ? tabOrg() : V.tab === 'network' ? tabNetwork() : V.tab === 'governance' ? tabGovernance() : V.tab === 'backup' ? tabBackup() : V.tab === 'appearance' && canCustomize() ? tabAppearance() : tabGeneral();
      if (canCustomize() && ['targets', 'org', 'network', 'governance'].indexOf(V.tab) > -1) {
        body = '<div class="note-box small settings-order-note">استخدم أسهم «الترتيب» بجانب الصفوف لحفظ ترتيبك في جداول هذا التبويب. ' +
          '<button type="button" class="btn btn-ghost btn-xs" id="settingsResetOrder">استعادة الترتيب الافتراضي</button></div>' + body;
      }
      html += body;
      return html;
    },
    mount: function (root) {
      attachTableOrdering(root);
      root.querySelectorAll('[data-tab]').forEach(function (b) {
        b.addEventListener('click', function () { V.tab = b.getAttribute('data-tab'); App.refresh(); });
      });
      var resetOrder = root.querySelector('#settingsResetOrder');
      if (resetOrder) resetOrder.addEventListener('click', function () {
        var savedOrders = K.Store.data.settings.rowOrders || {};
        var prefix = 'settings:' + V.tab + ':';
        Object.keys(savedOrders).forEach(function (key) { if (key.indexOf(prefix) === 0) delete savedOrders[key]; });
        K.Store.data.settings.rowOrders = savedOrders;
        K.Store.save();
        UI.toast('تمت استعادة الترتيب الافتراضي لهذا التبويب');
        App.refresh();
      });
      var appearanceForm = root.querySelector('#appearanceForm');
      if (appearanceForm) {
        var previewAppearance = function () { App.applyPlatformAppearance(readAppearanceForm(root)); };
        appearanceForm.querySelectorAll('input,select').forEach(function (control) {
          control.addEventListener('input', previewAppearance);
          control.addEventListener('change', previewAppearance);
        });
      }
      var appearanceSave = root.querySelector('#appearanceSave');
      if (appearanceSave) appearanceSave.addEventListener('click', function () {
        var values = readAppearanceForm(root);
        K.Store.data.settings.appearance = values;
        App.applyPlatformAppearance(values);
        K.Store.save();
        UI.toast('تم حفظ ألوان وخطوط المنصة');
        App.refresh();
      });
      var appearanceReset = root.querySelector('#appearanceReset');
      if (appearanceReset) appearanceReset.addEventListener('click', function () {
        UI.confirm({
          title: 'استعادة المظهر الافتراضي',
          message: 'سيتم استعادة ألوان وخطوط المنصة الافتراضية.',
          ok: 'استعادة',
          onOk: function () {
            K.Store.data.settings.appearance = Object.assign({}, App.appearanceDefaults);
            App.applyPlatformAppearance();
            K.Store.save();
            UI.toast('تمت استعادة المظهر الافتراضي');
            App.refresh();
          }
        });
      });
      var toggleCopyEdit = root.querySelector('#toggleCopyEdit');
      if (toggleCopyEdit) toggleCopyEdit.addEventListener('click', function () {
        App.state.copyEditMode = !App.state.copyEditMode;
        App.refresh();
      });
      var g = root.querySelector('#btnSaveGeneral');
      if (g) g.addEventListener('click', function () {
        var f = UI.formValues(root.querySelector('#setGeneral'));
        Object.assign(K.Store.data.settings, { bankName: f.bankName, shortName: f.shortName, unit: f.unit, dept: f.dept, slogan: f.slogan, policy: f.policy, lastReview: f.lastReview, nextReview: f.nextReview });
        K.Store.save(); UI.toast('تم حفظ إعدادات البنك وسياسة الجودة'); App.refresh();
      });
      var tg = root.querySelector('#btnSaveTargets');
      if (tg) tg.addEventListener('click', function () {
        var f = UI.formValues(root.querySelector('#setTargets'));
        var t = {};
        Object.keys(f).forEach(function (k) { var n = Number(f[k]); if (!isNaN(n) && f[k] !== '') t[k] = n; });
        K.Store.data.settings.targets = t;
        K.Store.save(); UI.toast('تم تحديث مستهدفات المؤشرات'); App.refresh();
      });
      var bnew = root.querySelector('#brNew');
      if (bnew) bnew.addEventListener('click', function () { branchModal(null); });
      var brExport = root.querySelector('#brExport');
      if (brExport) brExport.addEventListener('click', function () {
        UI.csv('الفروع-' + U.todayISO(),
          ['م','اسم الجهة','المحافظة','المدينة','العنوان','هاتف الجهة','إيميل الجهة','مدير الجهة','جوال المدير','إيميل المدير','النوع'],
          K.Store.data.branches.map(function (b) {
            return [b.code,b.name,b.governorate||b.city||'',b.city||'',b.address||'',b.phone||'',b.email||'',b.manager||'',b.managerPhone||'',b.managerEmail||'',b.type||'فرع'];
          }));
      });
      var brImport = root.querySelector('#brImport');
      if (brImport) brImport.addEventListener('change', function () {
        var file = this.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var rows = parseCsv(reader.result);
            if (!rows.length) throw new Error('empty');
            var result = importBranches(rows, rows[0].map(function (h) { return h.trim(); }));
            K.Store.save();
            UI.toast('تم استيراد ' + result.imported + ' فرعًا وتحديث ' + result.updated + ' فرعًا');
            App.refresh();
          } catch (e) { UI.toast('تعذر قراءة ملف CSV للفروع', 'err'); }
        };
        reader.readAsText(file);
      });
      root.querySelectorAll('[data-bredit]').forEach(function (b) {
        b.addEventListener('click', function () { branchModal(K.Store.data.branches.filter(function (x) { return x.id === b.getAttribute('data-bredit'); })[0]); });
      });
      root.querySelectorAll('[data-brdel]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-brdel');
          if (K.Store.data.branches.length <= 1) { UI.toast('لا يمكن حذف الفرع الوحيد', 'err'); return; }
          UI.confirmDelete('سيتم حذف الفرع من القوائم. السجلات المرتبطة به ستبقى لكن دون اسم فرع.', function () {
            var arr = K.Store.data.branches;
            arr.splice(arr.findIndex(function (x) { return x.id === id; }), 1);
            K.Store.save(); UI.toast('تم حذف الفرع'); App.refresh();
          });
        });
      });
      var atmNew = root.querySelector('#atmNew');
      if (atmNew) atmNew.addEventListener('click', function () { atmModal(null); });
      root.querySelectorAll('[data-atm-edit]').forEach(function (b) {
        b.addEventListener('click', function () {
          var atm = (K.Store.data.atms || []).filter(function (a) { return a.id === b.getAttribute('data-atm-edit'); })[0];
          if (atm) atmModal(atm);
        });
      });
      root.querySelectorAll('[data-atm-del]').forEach(function (b) {
        b.addEventListener('click', function () {
          var id = b.getAttribute('data-atm-del');
          UI.confirmDelete('سيتم حذف الصراف الآلي من السجل الحالي.', function () {
            var arr = K.Store.data.atms || [];
            arr.splice(arr.findIndex(function (a) { return a.id === id; }), 1);
            K.Store.save(); UI.toast('تم حذف الصراف الآلي'); App.refresh();
          });
        });
      });
      var atmExport = root.querySelector('#atmExport');
      if (atmExport) atmExport.addEventListener('click', function () {
        var atms = Array.isArray(K.Store.data.atms) ? K.Store.data.atms : [];
        UI.csv('الصرافات-الآلية-' + U.todayISO(),
          ['الكود', 'المنطقة', 'الفرع', 'الموقع', 'خط العرض', 'خط الطول', 'الحالة', 'تاريخ آخر مراجعة'],
          atms.map(function (a) {
            var branch = K.Store.data.branches.filter(function (b) { return b.id === a.branchId; })[0];
            return [a.code, a.area, branch ? branch.name : '', a.address, a.latitude, a.longitude, a.status || 'غير مصنف', a.lastReview || ''];
          }));
      });
      var atmImport = root.querySelector('#atmImport');
      if (atmImport) atmImport.addEventListener('change', function () {
        var file = this.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var rows = parseCsv(reader.result);
            if (!rows.length) throw new Error('empty');
            var headers = rows[0].map(function (h) { return h.trim(); });
            var result = importAtms(rows, headers);
            K.Store.save();
            UI.toast('تم استيراد ' + result.imported + ' صرافًا آليًا وتحديث ' + result.updated + ' سجلًا');
            App.refresh();
          } catch (e) { UI.toast('تعذر قراءة ملف CSV للصرافات', 'err'); }
        };
        reader.readAsText(file);
      });
      var unew = root.querySelector('#usrNew');
      if (unew) unew.addEventListener('click', function () { userModal(null); });
      root.querySelectorAll('[data-uredit]').forEach(function (b) {
        b.addEventListener('click', function () { userModal(K.Store.data.users.filter(function (x) { return x.id === b.getAttribute('data-uredit'); })[0]); });
      });
      root.querySelectorAll('[data-rdel]').forEach(function (b) {
        b.addEventListener('click', function () {
          UI.confirmDelete('سيتم حذف حساب المستخدم نهائيًا.', function () {
            var arr = K.Store.data.users;
            arr.splice(arr.findIndex(function (x) { return x.id === b.getAttribute('data-rdel'); }), 1);
            K.Store.save(); UI.toast('تم حذف المستخدم'); App.refresh();
          });
        });
      });
      var bk = root.querySelector('#btnBackup');
      if (bk) bk.addEventListener('click', UI.backup);
      var fi = root.querySelector('#fileImport');
      if (fi) fi.addEventListener('change', function () {
        var file = this.files[0];
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          try {
            var obj = JSON.parse(reader.result);
            if (!obj || !obj.branches || !obj.settings) throw new Error('bad');
            UI.confirm({
              title: 'استعادة نسخة احتياطية',
              message: 'سيتم استبدال جميع البيانات الحالية ببيانات الملف. هل تريد المتابعة؟',
              ok: 'استعادة', tone: 'red',
              onOk: function () {
                K.Store.replace(obj);
                UI.toast('تمت استعادة البيانات بنجاح');
                setTimeout(function () { location.reload(); }, 600);
              }
            });
          } catch (e) { UI.toast('ملف غير صالح — تأكد أنه نسخة احتياطية من المنصة', 'err'); }
        };
        reader.readAsText(file);
      });
      var rs = root.querySelector('#btnReset');
      if (rs) rs.addEventListener('click', function () {
        UI.confirm({
          title: 'إعادة تهيئة البيانات', tone: 'red', ok: 'نعم، أعد التهيئة',
          message: 'سيتم حذف كل السجلات الحالية واستبدالها بالبيانات التجريبية. لا يمكن التراجع.',
          onOk: function () {
            K.Store.reset();
            UI.toast('تمت إعادة تهيئة البيانات');
            setTimeout(function () { location.reload(); }, 600);
          }
        });
      });
    }
  };

  function branchModal(existing) {
    var isNew = !existing;
    var b = existing || { id: '', code: '', name: '', city: 'عدن', governorate: 'عدن', address: '', phone: '', email: '', manager: '', managerPhone: '', managerEmail: '', type: 'فرع' };
    var labels = branchLabels(b.type);
    UI.modal({
      title: isNew ? 'إضافة جهة' : 'تعديل الجهة',
      body: '<form id="brForm"><div class="form-grid">' +
        UI.field('النوع', UI.select('type', ['فرع', 'إدارة', 'إدارة عامة'], b.type)) +
        branchFormField('name', labels.name, UI.input('name', b.name, { req: true }), { span: true, req: true }) +
        UI.field('م (رقم التسلسل)', UI.input('code', b.code)) +
        UI.field('المحافظة', UI.input('governorate', b.governorate || b.city)) +
        UI.field('المدينة / المنطقة', UI.input('city', b.city)) +
        UI.field('العنوان التفصيلي', UI.input('address', b.address), { span: true }) +
        branchFormField('phone', labels.phone, UI.input('phone', b.phone), { span: true }) +
        branchFormField('email', labels.email, UI.input('email', b.email, { type: 'email' }), { span: true }) +
        branchFormField('manager', labels.manager, UI.input('manager', b.manager)) +
        branchFormField('managerPhone', labels.managerPhone, UI.input('managerPhone', b.managerPhone, { type: 'tel' })) +
        branchFormField('managerEmail', labels.managerEmail, UI.input('managerEmail', b.managerEmail, { type: 'email' }), { span: true }) +
        '</div></form>',
      footer: '<button class="btn btn-outline" data-close>إلغاء</button><button class="btn btn-primary" id="brSave">حفظ</button>',
      onMount: function (wrap, close) {
        wrap.querySelector('#f_type').addEventListener('change', function () {
          var nextLabels = branchLabels(this.value);
          wrap.querySelectorAll('[data-branch-label]').forEach(function (label) {
            label.textContent = nextLabels[label.getAttribute('data-branch-label')];
          });
        });
        wrap.querySelector('#brSave').addEventListener('click', function () {
          var f = UI.formValues(wrap.querySelector('#brForm'));
          if (!f.name) { UI.toast('اسم الجهة مطلوب', 'err'); return; }
          if (isNew) K.Store.data.branches.push({
            id: U.uid('b'), code: f.code, name: f.name, city: f.city,
            governorate: f.governorate, address: f.address, phone: f.phone, email: f.email,
            manager: f.manager, managerPhone: f.managerPhone, managerEmail: f.managerEmail, type: f.type
          });
          else Object.assign(existing, f);
          K.Store.save(); close(); UI.toast('تم الحفظ'); App.refresh();
        });
      }
    });
  }

  function branchFormField(key, label, inputHtml, opts) {
    opts = opts || {};
    return '<div class="field ' + (opts.span ? 'span-2' : '') + '">' +
      '<label><span data-branch-label="' + key + '">' + UI.esc(label) + '</span>' +
      (opts.req ? ' <span class="req">*</span>' : '') + '</label>' + inputHtml + '</div>';
  }

  function branchLabels(type) {
    var prefix = type === 'إدارة عامة' ? 'الإدارة العامة' : (type === 'إدارة' ? 'الإدارة' : 'الفرع');
    return {
      name: 'اسم ' + prefix,
      phone: 'هاتف ' + prefix,
      email: 'إيميل ' + prefix,
      manager: 'مدير ' + prefix,
      managerPhone: 'جوال مدير ' + prefix,
      managerEmail: 'إيميل مدير ' + prefix
    };
  }

  function importBranches(rows, headers) {
    var aliases = {
      code: ['م','الرمز','رمز الفرع','code'],
      name: ['الاسم','اسم الجهة','اسم الفرع','اسم الإدارة','اسم الإدارة العامة','اسم الفرع / الجهة','name'],
      governorate: ['المحافظة','governorate'],
      city: ['المدينة','المدينة / المنطقة','city'],
      address: ['العنوان','العنوان التفصيلي','address'],
      phone: ['الهاتف','هاتف الجهة','هاتف الفرع','هاتف الإدارة','هاتف الإدارة العامة','phone'],
      email: ['إيميل الجهة','ايميل الجهة','إيميل الفرع','إيميل الإدارة','إيميل الإدارة العامة','email'],
      manager: ['مدير الجهة','مدير الفرع','مدير الإدارة','مدير الإدارة العامة','manager'],
      managerPhone: ['جوال المدير','جوال مدير الفرع','جوال مدير الإدارة','جوال مدير الإدارة العامة','managerPhone'],
      managerEmail: ['إيميل المدير','ايميل المدير','إيميل مدير الفرع','إيميل مدير الإدارة','إيميل مدير الإدارة العامة','managerEmail'],
      type: ['النوع','type']
    };
    function col(key) {
      for (var i = 0; i < aliases[key].length; i++) {
        var idx = headers.indexOf(aliases[key][i]);
        if (idx > -1) return idx;
      }
      return -1;
    }
    var cCode=col('code'), cName=col('name'), cGov=col('governorate'), cCity=col('city');
    var cAddress=col('address'), cPhone=col('phone'), cEmail=col('email'), cManager=col('manager');
    var cManagerPhone=col('managerPhone'), cManagerEmail=col('managerEmail'), cType=col('type');
    if (cName < 0) throw new Error('missing name column');
    var imported=0, updated=0;
    for (var r=1;r<rows.length;r++) {
      var values=rows[r], name=cName>-1?(values[cName]||'').trim():'';
      if (!name) continue;
      var code=cCode>-1?(values[cCode]||'').trim():'';
      var existing=K.Store.data.branches.filter(function(b){return code && b.code===code || b.name===name;})[0];
      var payload={
        code:code,name:name,
        governorate:cGov>-1?(values[cGov]||''):(cCity>-1?values[cCity]||'':''),
        city:cCity>-1?(values[cCity]||''):(cGov>-1?values[cGov]||'':''),
        address:cAddress>-1?(values[cAddress]||''):'',
        phone:cPhone>-1?(values[cPhone]||''):'',
        email:cEmail>-1?(values[cEmail]||''):(existing?existing.email||'':''),
        manager:cManager>-1?(values[cManager]||''):'',
        managerPhone:cManagerPhone>-1?(values[cManagerPhone]||''):(existing?existing.managerPhone||'':''),
        managerEmail:cManagerEmail>-1?(values[cManagerEmail]||''):(existing?existing.managerEmail||'':''),
        type:cType>-1?(values[cType]||'فرع'):(/^الإدارة العامة/.test(name)?'إدارة عامة':'فرع')
      };
      if (existing) { Object.assign(existing,payload); updated++; }
      else { payload.id=U.uid('b'); K.Store.data.branches.push(payload); imported++; }
    }
    return {imported:imported,updated:updated};
  }

  function atmModal(existing) {
    var isNew = !existing;
    var a = existing || { id: '', code: '', branchId: 'b1', area: '', address: '', latitude: '', longitude: '', status: 'غير مصنف', lastReview: '' };
    UI.modal({
      title: isNew ? 'إضافة صراف آلي' : 'تعديل الصراف الآلي',
      sub: 'الكود والموقع والإحداثيات والفرع المرتبط',
      body: '<form id="atmForm"><div class="form-grid">' +
        UI.field('رمز الصراف', UI.input('code', a.code, { req: true }), { req: true }) +
        UI.field('الفرع المرتبط', UI.select('branchId', UI.branchOptions(false, false), a.branchId, { req: true }), { req: true }) +
        UI.field('المنطقة', UI.input('area', a.area)) +
        UI.field('الحالة التشغيلية', UI.select('status', ['غير مصنف', 'عامل', 'متوقف', 'قيد الصيانة', 'نفد النقد'], a.status || 'غير مصنف')) +
        UI.field('الموقع / الوصف', UI.input('address', a.address), { span: true }) +
        UI.field('خط العرض', UI.input('latitude', a.latitude, { type: 'number', step: '0.000001' })) +
        UI.field('خط الطول', UI.input('longitude', a.longitude, { type: 'number', step: '0.000001' })) +
        UI.field('تاريخ آخر مراجعة', UI.input('lastReview', a.lastReview, { type: 'date' })) +
        '</div></form>',
      footer: '<button class="btn btn-outline" data-close>إلغاء</button><button class="btn btn-primary" id="atmSave">حفظ الصراف</button>',
      onMount: function (wrap, close) {
        wrap.querySelector('#atmSave').addEventListener('click', function () {
          var f = UI.formValues(wrap.querySelector('#atmForm'));
          if (!f.code || !f.branchId) { UI.toast('رمز الصراف والفرع مطلوبان', 'err'); return; }
          var latitude = Number(f.latitude);
          var longitude = Number(f.longitude);
          if (f.latitude !== '' && (!isFinite(latitude) || latitude < -90 || latitude > 90)) { UI.toast('خط العرض غير صحيح', 'err'); return; }
          if (f.longitude !== '' && (!isFinite(longitude) || longitude < -180 || longitude > 180)) { UI.toast('خط الطول غير صحيح', 'err'); return; }
          var payload = {
            code: f.code.trim().toUpperCase(), branchId: f.branchId, area: f.area || '',
            address: f.address || '', latitude: f.latitude === '' ? null : latitude,
            longitude: f.longitude === '' ? null : longitude, status: f.status || 'غير مصنف', lastReview: f.lastReview || ''
          };
          if (!Array.isArray(K.Store.data.atms)) K.Store.data.atms = [];
          if (isNew) {
            payload.id = U.uid('atm');
            K.Store.data.atms.push(payload);
          } else {
            Object.assign(existing, payload);
          }
          K.Store.save(); close(); UI.toast(isNew ? 'تم إضافة الصراف الآلي' : 'تم تحديث الصراف الآلي'); App.refresh();
        });
      }
    });
  }

  function parseCsv(text) {
    var rows = [], row = [], field = '', quoted = false;
    text = String(text).replace(/^\ufeff/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    for (var i = 0; i < text.length; i++) {
      var ch = text.charAt(i);
      if (ch === '"') {
        if (quoted && text.charAt(i + 1) === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (ch === ',' && !quoted) {
        row.push(field); field = '';
      } else if (ch === '\n' && !quoted) {
        row.push(field); rows.push(row); row = []; field = '';
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function importAtms(rows, headers) {
    var aliases = {
      code: ['الكود', 'رمز الصراف', 'code'],
      area: ['المنطقة', 'المدينة / المنطقة', 'area'],
      branch: ['الفرع', 'branch', 'branchId'],
      address: ['الموقع', 'الموقع / الوصف', 'address'],
      latitude: ['خط العرض', 'latitude'],
      longitude: ['خط الطول', 'longitude'],
      status: ['الحالة', 'status'],
      lastReview: ['تاريخ آخر مراجعة', 'lastReview']
    };
    function col(key) {
      var names = aliases[key];
      for (var i = 0; i < names.length; i++) {
        var idx = headers.indexOf(names[i]);
        if (idx > -1) return idx;
      }
      return -1;
    }
    var cCode = col('code'), cArea = col('area'), cBranch = col('branch'), cAddress = col('address');
    var cLat = col('latitude'), cLng = col('longitude'), cStatus = col('status'), cReview = col('lastReview');
    if (cCode < 0) throw new Error('missing code column');
    if (!Array.isArray(K.Store.data.atms)) K.Store.data.atms = [];
    var imported = 0, updated = 0;
    for (var r = 1; r < rows.length; r++) {
      var values = rows[r];
      var code = cCode > -1 ? (values[cCode] || '').trim().toUpperCase() : '';
      if (!code) continue;
      var branchValue = cBranch > -1 ? (values[cBranch] || '').trim() : '';
      var branch = K.Store.data.branches.filter(function (b) {
        return b.id === branchValue || b.name === branchValue || b.city === branchValue;
      })[0];
      var existing = K.Store.data.atms.filter(function (a) { return a.code.toUpperCase() === code; })[0];
      var payload = {
        code: code,
        area: cArea > -1 ? values[cArea] || '' : '',
        branchId: branch ? branch.id : (existing ? existing.branchId : 'b1'),
        address: cAddress > -1 ? values[cAddress] || '' : '',
        latitude: cLat > -1 && values[cLat] !== '' ? Number(values[cLat]) : null,
        longitude: cLng > -1 && values[cLng] !== '' ? Number(values[cLng]) : null,
        status: cStatus > -1 && values[cStatus] ? values[cStatus] : 'غير مصنف',
        lastReview: cReview > -1 ? values[cReview] || '' : ''
      };
      if (existing) { Object.assign(existing, payload); updated++; }
      else { payload.id = U.uid('atm'); K.Store.data.atms.push(payload); imported++; }
    }
    return { imported: imported, updated: updated };
  }

  function userModal(existing) {
    var isNew = !existing;
    var u = existing || { id: '', name: '', username: '', password: '', role: 'viewer', branchId: 'b1', title: '' };
    UI.modal({
      title: isNew ? 'إضافة مستخدم' : 'تعديل المستخدم',
      body: '<form id="usrForm"><div class="form-grid">' +
        UI.field('الاسم الكامل', UI.input('name', u.name, { req: true }), { span: true, req: true }) +
        UI.field('اسم المستخدم', UI.input('username', u.username, { req: true }), { req: true }) +
        UI.field('كلمة المرور', UI.input('password', u.password, { req: isNew ? true : false }), { req: isNew, hint: isNew ? '' : 'اتركها فارغة للإبقاء على الحالية' }) +
        UI.field('الدور', UI.select('role', Object.keys(C.ROLES).map(function (k) { return { value: k, label: C.ROLES[k] }; }), u.role)) +
        UI.field('الفرع', UI.select('branchId', UI.branchOptions(false, false), u.branchId)) +
        UI.field('المسمى الوظيفي', UI.input('title', u.title)) +
        '</div></form>',
      footer: '<button class="btn btn-outline" data-close>إلغاء</button><button class="btn btn-primary" id="usrSave">حفظ</button>',
      onMount: function (wrap, close) {
        wrap.querySelector('#usrSave').addEventListener('click', function () {
          var f = UI.formValues(wrap.querySelector('#usrForm'));
          if (!f.name || !f.username) { UI.toast('الاسم واسم المستخدم مطلوبان', 'err'); return; }
          var dup = K.Store.data.users.some(function (x) { return x.username === f.username && x.id !== u.id; });
          if (dup) { UI.toast('اسم المستخدم مستخدم مسبقًا', 'err'); return; }
          if (isNew) {
            if (!f.password) { UI.toast('كلمة المرور مطلوبة للمستخدم الجديد', 'err'); return; }
            K.Store.data.users.push({ id: U.uid('u'), name: f.name, username: f.username, password: f.password, role: f.role, branchId: f.branchId, title: f.title });
          } else {
            var payload = { name: f.name, username: f.username, role: f.role, branchId: f.branchId, title: f.title };
            if (f.password) payload.password = f.password;
            Object.assign(existing, payload);
          }
          K.Store.save(); close(); UI.toast('تم حفظ المستخدم'); App.refresh();
        });
      }
    });
  }
})(window.KAK);
