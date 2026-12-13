self.addEventListener('push', function(e){
  var d = {};
  try { d = e.data.json(); } catch (err) { try { d = { text: e.data.text() }; } catch (e2) {} }
  var body = (d.from ? d.from + ': ' : '') + (d.text || 'رسالة جديدة');
  e.waitUntil(self.registration.showNotification('روم مولوتوف', {
    body: body,
    tag: 'mr-' + (d.id || Date.now()),
    data: { url: self.registration.scope }
  }));
});

self.addEventListener('notificationclick', function(e){
  e.notification.close();
  var u = (e.notification.data && e.notification.data.url) || self.registration.scope;
  e.waitUntil(clients.matchAll({type:'window'}).then(function(list){
    for (var i=0;i<list.length;i++){ if (list[i].url.indexOf(self.registration.scope)===0){ list[i].focus(); return; } }
    return clients.openWindow(u);
  }));
});
