/* نماذج العمل والسياسات ودليل الاعتماد */
(function (K) {
  'use strict';
  var U = K.U, UI = K.UI, App = K.App;
  var V = { filter: 'الكل', query: '' };
  var CATEGORIES = ['نموذج عمل', 'إجراء تشغيلي', 'دليل سياسة', 'تعليمات تشغيلية', 'نموذج فرع', 'نموذج إدارة'];
  var RICH_TAGS = {
    p: true, br: true, div: true, strong: true, b: true, em: true, i: true, u: true,
    ul: true, ol: true, li: true, h2: true, h3: true, h4: true, blockquote: true, span: true
  };

  function canManage() { return App.can('settings') || App.can('write'); }

  function contentLabel(category) { return 'نص ' + (category || 'الوثيقة'); }
  function fileLabel(category) { return 'ملف ' + (category || 'الوثيقة'); }

  function sanitizeRichText(value) {
    var html = String(value || '')
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<(script|style|iframe|object|svg|math|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, '')
      .replace(/<(script|style|iframe|object|svg|math|template)\b[^>]*\/?>/gi, '');
    return html.replace(/<\/?([a-z][a-z0-9]*)\b([^>]*)>/gi, function (match, name, attributes) {
      var tag = name.toLowerCase();
      var closing = /^<\//.test(match);
      if (tag === 'font') {
        if (closing) return '</span>';
        var fontStyle = [];
        var color = attributes.match(/\bcolor\s*=\s*["']?(#[0-9a-f]{3}(?:[0-9a-f]{3})?)\b/i);
        var size = attributes.match(/\bsize\s*=\s*["']?([1-7])\b/i);
        if (color) fontStyle.push('color:' + color[1]);
        if (size) fontStyle.push('font-size:' + ({ 1: '10px', 2: '13px', 3: '16px', 4: '18px', 5: '24px', 6: '32px', 7: '48px' })[size[1]]);
        return '<span' + (fontStyle.length ? ' style="' + fontStyle.join(';') + '"' : '') + '>';
      }
      if (!RICH_TAGS[tag]) return '';
      if (closing) return tag === 'br' ? '' : '</' + tag + '>';
      var styleAttribute = attributes.match(/\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i);
      var style = styleAttribute && (styleAttribute[1] || styleAttribute[2] || styleAttribute[3]) || '';
      var safeStyles = style.split(';').map(function (rule) {
        var pair = rule.split(':');
        var property = (pair[0] || '').trim().toLowerCase();
        var ruleValue = (pair.slice(1).join(':') || '').trim();
        if (property === 'text-align' && /^(left|right|center|justify)$/i.test(ruleValue)) return 'text-align:' + ruleValue.toLowerCase();
        if (property === 'font-size' && /^\d{1,2}(px|pt)$/i.test(ruleValue) && parseInt(ruleValue, 10) >= 8 && parseInt(ruleValue, 10) <= 48) return 'font-size:' + ruleValue.toLowerCase();
        if (property === 'color' && /^#[0-9a-f]{3}(?:[0-9a-f]{3})?$/i.test(ruleValue)) return 'color:' + ruleValue.toLowerCase();
        return '';
      }).filter(Boolean).join(';');
      return '<' + tag + (safeStyles ? ' style="' + safeStyles + '"' : '') + (tag === 'br' ? '>' : '>');
    });
  }

  function sessionToken() {
    try {
      var session = JSON.parse(localStorage.getItem(App.sessionKey) || '{}');
      return session.token || '';
    } catch (error) { return ''; }
  }

  function attachmentUrl(modelId, attachmentId) {
    return '/api/models/' + encodeURIComponent(modelId) + '/attachments/' + encodeURIComponent(attachmentId);
  }

  function downloadAttachment(modelId, attachment) {
    fetch(attachmentUrl(modelId, attachment.id), {
      headers: { Authorization: 'Bearer ' + sessionToken() },
      cache: 'no-store'
    }).then(function (response) {
      if (!response.ok) throw new Error('تعذر تنزيل الملف. تحقق من صلاحية الدخول.');
      return response.blob();
    }).then(function (blob) {
      var link = document.createElement('a');
      var objectUrl = URL.createObjectURL(blob);
      link.href = objectUrl;
      link.download = attachment.name;
      link.click();
      setTimeout(function () { URL.revokeObjectURL(objectUrl); }, 1000);
    }).catch(function (error) {
      UI.toast(error.message || 'تعذر تنزيل الملف', 'err');
    });
  }

  function uploadAttachment(modelId, file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('تعذرت قراءة الملف المحدد')); };
      reader.onload = function () {
        var dataUrl = String(reader.result || '');
        var separator = dataUrl.indexOf(',');
        if (separator < 0) { reject(new Error('تعذر تجهيز الملف للرفع')); return; }
        fetch('/api/models/' + encodeURIComponent(modelId) + '/attachments', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + sessionToken() },
          body: JSON.stringify({ name: file.name, data: dataUrl.slice(separator + 1) })
        }).then(function (response) {
          return response.json().catch(function () { return {}; }).then(function (body) {
            if (!response.ok) throw new Error(body.error || 'تعذر رفع الملف');
            resolve(body.attachment);
          });
        }).catch(reject);
      };
      reader.readAsDataURL(file);
    });
  }

  function formatBytes(size) {
    if (!size) return '';
    return size >= 1024 * 1024 ? (size / (1024 * 1024)).toFixed(1) + ' MB' : Math.max(1, Math.round(size / 1024)) + ' KB';
  }

  function attachmentList(model, editable) {
    var attachments = Array.isArray(model.attachments) ? model.attachments : [];
    if (!attachments.length) return '<div class="small sub" data-model-file-list>لا توجد ملفات مرفقة.</div>';
    return '<div class="model-files-list" data-model-file-list>' + attachments.map(function (attachment) {
      return '<div class="model-file-row"><span><b>' + UI.esc(attachment.name) + '</b>' +
        (attachment.size ? '<small>' + UI.esc(formatBytes(attachment.size)) + '</small>' : '') + '</span>' +
        '<span class="row-actions"><button type="button" class="btn btn-outline btn-xs" data-model-file-download="' + UI.esc(attachment.id) + '">' + UI.icon('download') + ' تنزيل</button>' +
        (editable ? '<button type="button" class="btn btn-ghost btn-xs" data-model-file-delete="' + UI.esc(attachment.id) + '" title="حذف الملف">' + UI.icon('trash') + '</button>' : '') +
        '</span></div>';
    }).join('') + '</div>';
  }

  function bindAttachmentActions(wrap, model, editable) {
    if (wrap._modelFileActionsBound) return;
    wrap._modelFileActionsBound = true;
    wrap.addEventListener('click', function (event) {
      var button = event.target;
      while (button && button !== wrap && !button.hasAttribute('data-model-file-download') && !button.hasAttribute('data-model-file-delete')) {
        button = button.parentNode;
      }
      if (!button || button === wrap) return;
      var downloadId = button.getAttribute('data-model-file-download');
      if (downloadId) {
        var attachment = (model.attachments || []).filter(function (item) { return item.id === downloadId; })[0];
        if (attachment) downloadAttachment(model.id, attachment);
        return;
      }
      if (!editable) return;
      var attachmentId = button.getAttribute('data-model-file-delete');
      fetch(attachmentUrl(model.id, attachmentId), {
        method: 'DELETE',
        headers: { Authorization: 'Bearer ' + sessionToken() }
      }).then(function (response) {
        return response.json().catch(function () { return {}; }).then(function (body) {
          if (!response.ok) throw new Error(body.error || 'تعذر حذف الملف');
          model.attachments = (model.attachments || []).filter(function (item) { return item.id !== attachmentId; });
          return K.Store.save();
        });
      }).then(function (saved) {
        if (saved === false) throw new Error('تعذر حفظ تحديث قائمة المرفقات');
        var list = wrap.querySelector('[data-model-file-list]');
        if (list) list.outerHTML = attachmentList(model, editable);
        UI.toast('تم حذف الملف المرفق');
      }).catch(function (error) { UI.toast(error.message || 'تعذر حذف الملف', 'err'); });
    });
  }

  function ensureModels() {
    if (!Array.isArray(K.Store.data.models)) K.Store.data.models = [];
  }

  function statusTone(status) {
    if (status === 'اعتماد') return 'b-green';
    if (status === 'مراجعة') return 'b-gold';
    if (status === 'مسودة') return 'b-gray';
    return 'b-gray';
  }

  function modelModal(existing) {
    if (!canManage()) return;
    ensureModels();
    var isNew = !existing;
    var record = existing;
    var m = existing || {
      code: '', title: '', category: 'نموذج عمل', scope: 'المنصة العامة',
      owner: '', version: '1.0', status: 'مسودة',
      reviewDate: U.todayISO(), nextReview: U.addDays(U.todayISO(), 365),
      summary: '', content: '', attachments: []
    };
    var commands = [
      ['bold', 'عريض', 'B'], ['italic', 'مائل', 'I'], ['underline', 'تحته خط', 'U'],
      ['insertUnorderedList', 'قائمة نقطية', '• قائمة'], ['insertOrderedList', 'قائمة مرقمة', '1. قائمة'],
      ['justifyRight', 'محاذاة لليمين', 'يمين'], ['justifyCenter', 'توسيط', 'وسط'],
      ['removeFormat', 'مسح التنسيق', 'مسح']
    ];
    var toolbar = '<div class="model-editor-toolbar" role="toolbar" aria-label="أدوات تنسيق النص">' +
      commands.map(function (item) {
        return '<button type="button" class="btn btn-outline btn-xs" data-editor-command="' + item[0] + '" title="' + item[1] + '">' + item[2] + '</button>';
      }).join('') +
      '<label class="model-editor-control">حجم الخط <select data-editor-size aria-label="حجم الخط">' +
      '<option value="2">صغير</option><option value="3" selected>عادي</option><option value="4">كبير</option><option value="5">كبير جدًا</option></select></label>' +
      '<label class="model-editor-control">لون الخط <input type="color" data-editor-color aria-label="لون الخط" value="#20243a"></label>' +
      '</div>';
    var editorContent = sanitizeRichText(m.content);
    UI.modal({
      title: isNew ? 'إضافة نموذج أو دليل' : 'تحديث النموذج أو الدليل',
      size: '',
      body: '<form id="modelForm"><div class="form-grid">' +
        UI.field('رمز الوثيقة', UI.input('code', m.code), { req: true }) +
        UI.field('الإصدار', UI.input('version', m.version), { req: true }) +
        UI.field('العنوان', UI.input('title', m.title, { req: true }), { span: true, req: true }) +
        UI.field('التصنيف', UI.select('category', CATEGORIES, m.category), { req: true }) +
        UI.field('نطاق التطبيق', UI.select('scope', ['المنصة العامة', 'الإدارة العامة', 'الفروع والإدارات', 'الفروع', 'إدارة محددة'], m.scope), { req: true }) +
        UI.field('الجهة المالكة', UI.input('owner', m.owner), { span: true, req: true }) +
        UI.field('حالة المراجعة', UI.select('status', ['مسودة', 'مراجعة', 'اعتماد'], m.status)) +
        UI.field('تاريخ المراجعة', UI.input('reviewDate', m.reviewDate, { type: 'date' })) +
        UI.field('موعد المراجعة القادمة', UI.input('nextReview', m.nextReview, { type: 'date' })) +
        UI.field('ملخص الوثيقة', UI.textarea('summary', m.summary, { rows: 3 }), { span: true, req: true }) +
        '<div class="field span-2"><label data-model-content-label>' + UI.esc(contentLabel(m.category)) + ' <span class="req">*</span></label>' +
        (canManage() ? toolbar : '') +
        '<div id="modelContent" class="model-rich-editor" contenteditable="' + (canManage() ? 'true' : 'false') + '" role="textbox" aria-multiline="true" data-placeholder="اكتب ' + UI.esc(contentLabel(m.category)) + '">' + editorContent + '</div></div>' +
        '<div class="field span-2"><label data-model-file-label>' + UI.esc(fileLabel(m.category)) + '</label>' +
        (canManage() ? '<label class="model-file-picker btn btn-outline" for="modelFiles">' + UI.icon('upload') + ' اختيار ملفات Word أو PDF</label><input id="modelFiles" type="file" accept=".doc,.docx,.odt,.pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/pdf,application/vnd.oasis.opendocument.text" multiple hidden><small class="sub">يمكن إرفاق Word أو PDF (حتى 10 ميغابايت للملف). الرفع والتعديل متاحان لمسؤولي النظام والجودة فقط.</small><small class="model-selected-files" data-model-selected-files></small>' : '') +
        attachmentList(m, canManage()) + '</div>' +
        '</div></form>',
      footer: '<button class="btn btn-outline" data-close>إلغاء</button><button class="btn btn-primary" id="modelSave">حفظ وإضافته للمراجعة</button>',
      onMount: function (wrap, close) {
        var editor = wrap.querySelector('#modelContent');
        var categorySelect = wrap.querySelector('[name="category"]');
        if (categorySelect) categorySelect.addEventListener('change', function () {
          wrap.querySelector('[data-model-content-label]').textContent = contentLabel(this.value) + ' *';
          wrap.querySelector('[data-model-file-label]').textContent = fileLabel(this.value);
          if (editor) editor.setAttribute('data-placeholder', 'اكتب ' + contentLabel(this.value));
        });
        var fileInput = wrap.querySelector('#modelFiles');
        if (fileInput) fileInput.addEventListener('change', function () {
          var selectedFiles = Array.prototype.slice.call(this.files || []);
          wrap.querySelector('[data-model-selected-files]').textContent = selectedFiles.map(function (file) {
            return file.name + ' (' + formatBytes(file.size) + ')';
          }).join('، ');
        });
        if (editor) {
          editor.addEventListener('paste', function (event) {
            event.preventDefault();
            var clipboard = event.clipboardData;
            if (!clipboard) return;
            var pastedHtml = clipboard.getData('text/html');
            var pastedText = clipboard.getData('text/plain');
            var safeClipboard = pastedHtml
              ? sanitizeRichText(pastedHtml)
              : UI.esc(pastedText).replace(/\r?\n/g, '<br>');
            if (safeClipboard) {
              editor.focus();
              document.execCommand('insertHTML', false, safeClipboard);
            }
          });
          editor.addEventListener('drop', function (event) {
            event.preventDefault();
          });
          wrap.querySelectorAll('[data-editor-command]').forEach(function (button) {
            button.addEventListener('mousedown', function (event) { event.preventDefault(); });
            button.addEventListener('click', function () {
              editor.focus();
              document.execCommand(button.getAttribute('data-editor-command'), false, null);
            });
          });
          var fontSize = wrap.querySelector('[data-editor-size]');
          if (fontSize) fontSize.addEventListener('change', function () {
            editor.focus();
            document.execCommand('fontSize', false, this.value);
          });
          var fontColor = wrap.querySelector('[data-editor-color]');
          if (fontColor) fontColor.addEventListener('input', function () {
            editor.focus();
            document.execCommand('foreColor', false, this.value);
          });
        }
        bindAttachmentActions(wrap, m, canManage());
        var saveButton = wrap.querySelector('#modelSave');
        saveButton.addEventListener('click', async function () {
          var f = UI.formValues(wrap.querySelector('#modelForm'));
          var content = sanitizeRichText(editor ? editor.innerHTML : '');
          var fileInput = wrap.querySelector('#modelFiles');
          var pendingFiles = fileInput ? Array.prototype.slice.call(fileInput.files || []) : [];
          if (!f.code || !f.title || !f.owner || !f.summary || !editor || !editor.textContent.trim()) {
            UI.toast('يرجى استكمال رمز الوثيقة وعنوانها والجهة والملخص والنص', 'err');
            return;
          }
          if (pendingFiles.some(function (file) { return file.size > 10 * 1024 * 1024; })) {
            UI.toast('حجم الملف الواحد لا يتجاوز 10 ميغابايت', 'err');
            return;
          }
          saveButton.disabled = true;
          var originalText = saveButton.textContent;
          saveButton.textContent = 'جارٍ الحفظ...';
          try {
          var payload = {
            code: f.code.trim(), title: f.title.trim(), category: f.category, scope: f.scope,
            owner: f.owner.trim(), version: f.version.trim(), status: f.status,
            reviewDate: f.reviewDate, nextReview: f.nextReview,
            summary: f.summary.trim(), content: content, attachments: Array.isArray(m.attachments) ? m.attachments : []
          };
          if (isNew) {
            payload.id = U.uid('mdl');
            payload.history = [{ version: payload.version, date: U.todayISO(), action: 'إنشاء وإرسال للمراجعة', by: App.state.user.name }];
            K.Store.data.models.push(payload);
            record = payload;
            isNew = false;
          } else {
            var oldStatus = record.status;
            var changedStatus = oldStatus !== payload.status;
            Object.assign(record, payload);
            record.history = record.history || [];
            record.history.unshift({
              version: payload.version,
              date: U.todayISO(),
              action: changedStatus ? 'تغيير الحالة إلى ' + payload.status : 'تحديث الوثيقة',
              by: App.state.user.name
            });
          }
          var saved = await K.Store.save();
          if (saved === false && pendingFiles.length) throw new Error('تعذر حفظ الوثيقة على الخادم قبل رفع الملفات.');
          for (var i = 0; i < pendingFiles.length; i++) {
            var attachment = await uploadAttachment(record.id, pendingFiles[i]);
            record.attachments = record.attachments || [];
            record.attachments.push(attachment);
            if (await K.Store.save() === false) throw new Error('تم رفع الملف لكن تعذر حفظ بياناته محليًا؛ حدّث الصفحة للتحقق من المرفق.');
          }
          close();
          UI.toast(pendingFiles.length ? 'تم حفظ الوثيقة ورفع الملفات' : (isNew ? 'تمت إضافة الوثيقة للمراجعة' : 'تم تحديث الوثيقة'));
          App.refresh();
          } catch (error) {
            saveButton.disabled = false;
            saveButton.textContent = originalText;
            UI.toast(error.message || 'تعذر حفظ الوثيقة أو رفع الملف', 'err');
          }
        });
      }
    });
  }

  function transitionModel(model, status) {
    var action = status === 'مراجعة' ? 'إرسال للمراجعة' : (status === 'اعتماد' ? 'اعتماد' : 'إعادة إلى المسودة');
    UI.confirm({
      title: action,
      message: 'سيتم تغيير حالة «' + model.title + '» إلى «' + status + '». هل تريد المتابعة؟',
      ok: action,
      onOk: function () {
        model.status = status;
        model.reviewDate = U.todayISO();
        model.history = model.history || [];
        model.history.unshift({
          version: model.version,
          date: U.todayISO(),
          action: action,
          by: App.state.user.name
        });
        K.Store.save();
        UI.toast('تمت عملية «' + action + '»');
        App.refresh();
      }
    });
  }

  function deleteModel(model) {
    UI.confirmDelete('سيتم حذف الوثيقة «' + model.title + '» وسجل مراجعتها من المنصة.', function () {
      K.Store.data.models = K.Store.data.models.filter(function (m) { return m.id !== model.id; });
      K.Store.save();
      UI.toast('تم حذف الوثيقة');
      App.refresh();
    });
  }

  function detailsModal(model) {
    var history = (model.history || []).map(function (h) {
      return '<tr><td>' + UI.esc(h.version || '—') + '</td><td>' + UI.esc(h.date || '—') + '</td><td>' + UI.esc(h.action || '—') + '</td><td>' + UI.esc(h.by || '—') + '</td></tr>';
    }).join('');
    var rawContent = String(model.content || '—');
    var detailContent = sanitizeRichText(rawContent.indexOf('<') === -1
      ? UI.esc(rawContent).replace(/\r?\n/g, '<br>')
      : rawContent);
    UI.modal({
      title: model.title,
      sub: model.code + ' · الإصدار ' + model.version,
      body: '<div class="form-grid">' +
        UI.field('التصنيف', '<div>' + UI.esc(model.category) + '</div>') +
        UI.field('نطاق التطبيق', '<div>' + UI.esc(model.scope) + '</div>') +
        UI.field('الجهة المالكة', '<div>' + UI.esc(model.owner) + '</div>') +
        UI.field('الحالة', '<div>' + UI.badge(model.status, statusTone(model.status)) + '</div>', { req: false }) +
        UI.field('تاريخ المراجعة', '<div>' + UI.esc(model.reviewDate || '—') + '</div>') +
        UI.field('المراجعة القادمة', '<div>' + UI.esc(model.nextReview || '—') + '</div>') +
        '</div><div class="card mt-2"><div class="card-head"><h3>ملخص الوثيقة</h3></div><div class="card-body small">' + UI.esc(model.summary) + '</div></div>' +
        '<div class="card mt-2"><div class="card-head"><h3>' + UI.esc(contentLabel(model.category)) + '</h3></div><div class="card-body small model-rich-read">' + detailContent + '</div></div>' +
        '<div class="card mt-2"><div class="card-head"><h3>' + UI.esc(fileLabel(model.category)) + '</h3></div><div class="card-body">' + attachmentList(model, false) + '</div></div>' +
        '<div class="card mt-2"><div class="card-head"><h3>سجل المراجعة والاعتماد</h3></div>' +
        '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr><th>الإصدار</th><th>التاريخ</th><th>الإجراء</th><th>بواسطة</th></tr></thead><tbody>' +
        (history || '<tr><td colspan="4" class="tbl-empty">لا يوجد سجل سابق</td></tr>') +
        '</tbody></table></div></div>',
      footer: '<button class="btn btn-outline" data-close>إغلاق</button>',
      onMount: function (wrap) { bindAttachmentActions(wrap, model, false); }
    });
  }

  K.views.models = {
    roles: ['admin', 'quality', 'committee', 'branch', 'viewer'],
    render: function () {
      ensureModels();
      var models = K.Store.data.models;
      var query = V.query.toLowerCase();
      var filtered = models.filter(function (m) {
        var stateMatch = V.filter === 'الكل' || m.status === V.filter;
        var text = [m.code, m.title, m.category, m.scope, m.owner].join(' ').toLowerCase();
        return stateMatch && (!query || text.indexOf(query) > -1);
      });
      var counts = {
        الكل: models.length,
        مسودة: models.filter(function (m) { return m.status === 'مسودة'; }).length,
        مراجعة: models.filter(function (m) { return m.status === 'مراجعة'; }).length,
        اعتماد: models.filter(function (m) { return m.status === 'اعتماد'; }).length
      };
      var manage = canManage();
      var html = '<div class="page-head"><div><h1>نماذج العمل والسياسات</h1>' +
        '<div class="desc">إدارة نماذج الإدارات والفروع ودلائل السياسات والإجراءات عبر المراجعة والتحديث واعتماد الإصدار.</div></div>' +
        '<div class="actions">' + (manage ? '<button class="btn btn-primary" id="modelNew">' + UI.icon('plus') + ' إضافة وثيقة</button>' : '') +
        '<button class="btn btn-outline" id="modelExport">' + UI.icon('download') + ' تصدير CSV</button></div></div>';
      html += '<div class="stats">';
      html += UI.kpiCard({ label: 'إجمالي الوثائق', icon: 'file', value: UI.n(counts.الكل), unit: 'وثيقة', progress: 100 });
      html += UI.kpiCard({ label: 'بحاجة للمراجعة', icon: 'search', value: UI.n(counts.مراجعة), unit: 'وثيقة', progress: counts.الكل ? Math.round(counts.مراجعة / counts.الكل * 100) : 0 });
      html += UI.kpiCard({ label: 'معتمدة', icon: 'checkc', value: UI.n(counts.اعتماد), unit: 'وثيقة', progress: counts.الكل ? Math.round(counts.اعتماد / counts.الكل * 100) : 0 });
      html += '</div>';
      html += '<div class="card mt-2"><div class="card-head"><h3>سجل الوثائق وإصدارات الاعتماد</h3><div class="tools">' +
        '<input id="modelSearch" value="' + UI.esc(V.query) + '" placeholder="بحث برمز الوثيقة أو الاسم أو الجهة" style="width:min(290px,45vw)">' +
        '</div></div>';
      html += '<div class="tabs" style="padding-inline:16px">' +
        ['الكل', 'مسودة', 'مراجعة', 'اعتماد'].map(function (status) {
          return '<button data-model-filter="' + status + '" class="' + (V.filter === status ? 'active' : '') + '">' + status + ' (' + counts[status] + ')</button>';
        }).join('') + '</div>';
      html += '<div class="table-wrap" style="border:0;border-radius:0"><table class="tbl"><thead><tr>' +
        '<th>الرمز</th><th>الوثيقة</th><th>التصنيف</th><th>نطاق التطبيق</th><th>الجهة المالكة</th><th>الإصدار</th><th>الحالة</th><th>المراجعة القادمة</th><th></th></tr></thead><tbody>';
      if (!filtered.length) {
        html += '<tr><td colspan="9" class="tbl-empty">لا توجد وثائق مطابقة لخيارات البحث.</td></tr>';
      } else {
        filtered.forEach(function (m) {
          html += '<tr><td class="mono num">' + UI.esc(m.code) + '</td><td><b>' + UI.esc(m.title) + '</b></td>' +
            '<td class="sub">' + UI.esc(m.category) + '</td><td class="sub">' + UI.esc(m.scope) + '</td>' +
            '<td class="sub">' + UI.esc(m.owner) + '</td><td class="ltr num">' + UI.esc(m.version) + '</td>' +
            '<td>' + UI.badge(m.status, statusTone(m.status)) + '</td><td class="ltr">' + UI.esc(m.nextReview || '—') + '</td>' +
            '<td><div class="row-actions">' +
            '<button class="btn btn-ghost btn-xs" data-model-details="' + m.id + '" title="عرض التفاصيل">عرض</button>' +
            (manage ? '<button class="btn btn-ghost btn-xs" data-model-edit="' + m.id + '" title="تحديث">تحديث</button>' +
              (m.status !== 'مراجعة' ? '<button class="btn btn-ghost btn-xs" data-model-review="' + m.id + '" title="إرسال للمراجعة">مراجعة</button>' : '') +
              (m.status !== 'اعتماد' ? '<button class="btn btn-ghost btn-xs" data-model-approve="' + m.id + '" title="اعتماد">اعتماد</button>' : '') +
              '<button class="btn btn-ghost btn-xs" data-model-delete="' + m.id + '" title="حذف">' + UI.icon('trash') + '</button>' : '') +
            '</div></td></tr>';
        });
      }
      html += '</tbody></table></div></div>';
      html += '<div class="note-box gold mt-2 small"><b>آلية الاعتماد المقترحة:</b> الإنشاء كمسودة ← إرسال للمراجعة ← تحديث أو تعديل الإصدار ← اعتماد رسمي من الجهة المخولة. يجب أن يسبق الاعتماد مراجعة السياسة والإجراء والاختصاص المصرفي والرقابي المعتمد.</div>';
      return html;
    },
    mount: function (root) {
      var newButton = root.querySelector('#modelNew');
      if (newButton) newButton.addEventListener('click', function () { modelModal(null); });
      var search = root.querySelector('#modelSearch');
      if (search) search.addEventListener('input', function () { V.query = this.value; App.refresh(); });
      root.querySelectorAll('[data-model-filter]').forEach(function (button) {
        button.addEventListener('click', function () { V.filter = button.getAttribute('data-model-filter'); App.refresh(); });
      });
      root.querySelectorAll('[data-model-details]').forEach(function (button) {
        button.addEventListener('click', function () {
          var model = K.Store.data.models.filter(function (m) { return m.id === button.getAttribute('data-model-details'); })[0];
          if (model) detailsModal(model);
        });
      });
      root.querySelectorAll('[data-model-edit]').forEach(function (button) {
        button.addEventListener('click', function () {
          var model = K.Store.data.models.filter(function (m) { return m.id === button.getAttribute('data-model-edit'); })[0];
          if (model) modelModal(model);
        });
      });
      root.querySelectorAll('[data-model-review]').forEach(function (button) {
        button.addEventListener('click', function () {
          var model = K.Store.data.models.filter(function (m) { return m.id === button.getAttribute('data-model-review'); })[0];
          if (model) transitionModel(model, 'مراجعة');
        });
      });
      root.querySelectorAll('[data-model-approve]').forEach(function (button) {
        button.addEventListener('click', function () {
          var model = K.Store.data.models.filter(function (m) { return m.id === button.getAttribute('data-model-approve'); })[0];
          if (model) transitionModel(model, 'اعتماد');
        });
      });
      root.querySelectorAll('[data-model-delete]').forEach(function (button) {
        button.addEventListener('click', function () {
          var model = K.Store.data.models.filter(function (m) { return m.id === button.getAttribute('data-model-delete'); })[0];
          if (model) deleteModel(model);
        });
      });
      var exportButton = root.querySelector('#modelExport');
      if (exportButton) exportButton.addEventListener('click', function () {
        UI.csv('نماذج-السياسات-' + U.todayISO(),
          ['الرمز', 'العنوان', 'التصنيف', 'نطاق التطبيق', 'الجهة المالكة', 'الإصدار', 'الحالة', 'تاريخ المراجعة', 'المراجعة القادمة', 'ملخص'],
          K.Store.data.models.map(function (m) {
            return [m.code, m.title, m.category, m.scope, m.owner, m.version, m.status, m.reviewDate || '', m.nextReview || '', m.summary || ''];
          }));
      });
    }
  };
})(window.KAK);
