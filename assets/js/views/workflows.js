/* خرائط تدفق إجراءات الجودة */
(function (K) {
  'use strict';
  var UI = K.UI, U = K.U, App = K.App;

  function inScope(rows, dateField) {
    var range = App.range();
    return rows.filter(function (row) {
      if (App.state.branchId && row.branchId !== App.state.branchId) return false;
      var date = row[dateField];
      return !date || ((!range.from || date >= range.from) && (!range.to || date <= range.to));
    });
  }

  function node(step, index, total) {
    var state = step.count ? 'has-records' : 'empty';
    return '<div class="flow-node ' + state + '">' +
      '<div class="flow-node-head"><span class="flow-node-index">' + (index + 1) + '</span>' +
      '<span class="flow-node-count">' + UI.n(step.count) + '</span></div>' +
      '<h3>' + UI.esc(step.title) + '</h3>' +
      '<p>' + UI.esc(step.description) + '</p>' +
      (step.action ? '<button class="btn btn-outline flow-action" data-flow-go="' + step.action + '">' + UI.esc(step.actionLabel || 'فتح السجل') + ' ' + UI.icon('arrow') + '</button>' : '') +
      '</div>' + (index < total - 1 ? '<div class="flow-connector" aria-hidden="true"><span></span></div>' : '');
  }

  function flowCard(title, subtitle, icon, steps, note) {
    return '<section class="card flow-card">' +
      '<div class="card-head"><div class="flow-title">' + UI.icon(icon) + '<div><h2>' + UI.esc(title) + '</h2><p>' + UI.esc(subtitle) + '</p></div></div></div>' +
      '<div class="card-body"><div class="flow-track">' + steps.map(function (step, index) {
        return node(step, index, steps.length);
      }).join('') + '</div>' +
      (note ? '<div class="note-box gold flow-note">' + UI.esc(note) + '</div>' : '') +
      '</div></section>';
  }

  K.views.workflows = {
    roles: ['admin', 'quality', 'committee', 'branch', 'viewer'],
    render: function () {
      var complaints = inScope(K.Store.data.complaints, 'receivedDate');
      var findings = inScope(K.Store.data.findings, 'foundDate');
      var openComplaints = complaints.filter(function (item) { return item.status !== 'closed'; });
      var lateComplaints = openComplaints.filter(function (item) { return item.dueDate && item.dueDate < U.todayISO(); });
      var openFindings = findings.filter(function (item) { return item.status !== 'closed'; });
      var lateFindings = openFindings.filter(function (item) { return item.dueDate && item.dueDate < U.todayISO(); });

      var complaintSteps = [
        { title: 'استلام وتسجيل', description: 'تسجيل بيانات الشكوى وإنشاء رقم مرجعي.', count: complaints.length, action: '#/complaints', actionLabel: 'عرض الشكاوى' },
        { title: 'تصنيف وتحديد المهلة', description: 'نوع الشكوى يحدد مهلة المعالجة تلقائيًا.', count: complaints.filter(function (item) { return !!item.type && !!item.dueDate; }).length, action: '#/complaints' },
        { title: 'إحالة ومعالجة', description: 'تعيين المسؤول وتحديث الحالة أثناء التحقيق.', count: complaints.filter(function (item) { return item.status === 'progress' || item.status === 'closed'; }).length, action: '#/complaints' },
        { title: 'حل وإبلاغ العميل', description: 'توثيق الإجراء وتاريخ الرد على العميل.', count: complaints.filter(function (item) { return !!item.action || !!item.responseDate; }).length, action: '#/complaints' },
        { title: 'تحليل ومنع التكرار', description: 'تحديد السبب الجذري والإجراء الوقائي.', count: complaints.filter(function (item) { return !!item.rootCause || !!item.preventiveAction; }).length, action: '#/complaints' },
        { title: 'إغلاق ومراجعة الرضا', description: 'إغلاق موثق وقياس رضا العميل عن الحل.', count: complaints.filter(function (item) { return item.status === 'closed'; }).length, action: '#/complaints' }
      ];

      var findingSteps = [
        { title: 'رصد وتسجيل', description: 'تسجيل مصدر الملاحظة والفرع وتاريخ الكشف.', count: findings.length, action: '#/findings', actionLabel: 'عرض الملاحظات' },
        { title: 'تصنيف الخطورة والمهلة', description: 'تحديد مستوى الخطورة وموعد الإنجاز المستهدف.', count: findings.filter(function (item) { return !!item.severity && !!item.dueDate; }).length, action: '#/findings' },
        { title: 'تحليل السبب الجذري', description: 'توثيق سبب الخلل لتحديد المعالجة المناسبة.', count: findings.filter(function (item) { return !!item.rootCause; }).length, action: '#/findings' },
        { title: 'تعيين المسؤول والإجراء', description: 'تحديد مسؤول التنفيذ وتوثيق الإجراء التصحيحي.', count: findings.filter(function (item) { return !!item.responsible || !!item.action; }).length, action: '#/findings' },
        { title: 'التحقق من الفاعلية', description: 'اختيار طريقة تحقق قبل اعتماد الإغلاق.', count: findings.filter(function (item) { return !!item.verifyMethod; }).length, action: '#/findings' },
        { title: 'إغلاق أو إعادة متابعة', description: 'إغلاق بعد التحقق؛ وتبقى غير الفعالة مفتوحة للمتابعة.', count: findings.filter(function (item) { return item.status === 'closed'; }).length, action: '#/findings' }
      ];

      return '<div class="flow-page">' +
        '<div class="note-box flow-intro">تعرض الخرائط أدناه مراحل العمل ومؤشرات السجلات المحفوظة حاليًا. استخدم محدد الفرع والفترة أعلى الصفحة لتصفية الأعداد، وافتح السجل من الأزرار للمتابعة.</div>' +
        '<div class="grid grid-4 flow-summary">' +
          '<div class="stat"><div class="stat-label">الشكاوى المفتوحة</div><div class="stat-value">' + UI.n(openComplaints.length) + '</div><div class="stat-sub">ضمن النطاق المحدد</div></div>' +
          '<div class="stat"><div class="stat-label">الشكاوى المتأخرة</div><div class="stat-value">' + UI.n(lateComplaints.length) + '</div><div class="stat-sub">تجاوزت موعد الاستحقاق</div></div>' +
          '<div class="stat"><div class="stat-label">الملاحظات المفتوحة</div><div class="stat-value">' + UI.n(openFindings.length) + '</div><div class="stat-sub">تحتاج إلى متابعة</div></div>' +
          '<div class="stat"><div class="stat-label">الملاحظات المتأخرة</div><div class="stat-value">' + UI.n(lateFindings.length) + '</div><div class="stat-sub">تجاوزت موعد الإنجاز</div></div>' +
        '</div>' +
        flowCard('مسار الشكوى', 'من الاستلام إلى الإغلاق ومراجعة رضا العميل', 'message', complaintSteps, 'قرار المتابعة: إذا تجاوزت الشكوى مهلة المعالجة، تُتابع كحالة متأخرة؛ وإذا لم يرضَ العميل عن الحل، تُراجع المعالجة ويُنظر في إجراء تصحيحي لمنع التكرار.') +
        flowCard('مسار الملاحظة والإجراء التصحيحي', 'من الرصد إلى التحقق من الفاعلية والإغلاق', 'alert', findingSteps, 'قرار الإغلاق: لا يُعتمد الإغلاق إلا بعد توثيق الإجراء وطريقة التحقق. عند تكرار الخلل أو عدم فاعلية الإجراء، تستمر المتابعة ويُعاد تقييم السبب الجذري.') +
      '</div>';
    },
    mount: function (root) {
      root.querySelectorAll('[data-flow-go]').forEach(function (button) {
        button.addEventListener('click', function () {
          App.go(button.getAttribute('data-flow-go'));
        });
      });
    }
  };
})(window.KAK);
