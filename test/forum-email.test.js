'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const { test } = require('node:test');
const vm = require('node:vm');

function forumRoutes(isAdmin, body) {
  const mail = [];
  const writes = [];
  const notifications = [];
  const dependencies = {
    '../db': {
      forumCreateThread: (_, title, text) => { writes.push(text); return 5; },
      forumCreatePost: (_, userId, text) => { writes.push(text); return { id: 8 }; },
      forumIsAdmin: () => isAdmin,
      getUserById: () => ({ username: 'Player <name>' }),
    },
    '../request-helpers': {
      authenticate: async () => 7,
      send: (_, status) => assert.equal(status, 200),
      readBody: async () => ({ title: 'New thread', body }),
    },
    '../sse': { userBadgePushAll: () => notifications.push(true) },
    '../email': { sendAdminEmail: (...args) => mail.push(args) },
    '../forum': require('../server/forum'),
    '../html-escape': require('../server/html-escape'),
    '../paths': { ATTACHMENTS_DIR: '/unused' },
    '../not-found': {},
  };
  const module = { exports: {} };
  vm.runInNewContext(fs.readFileSync(require.resolve('../server/routes/forum'), 'utf8'), {
    module, require: name => dependencies[name] || require(name),
  });
  return { ...module.exports, mail, writes, notifications };
}

test('admin forum threads and replies post normally without emailing the admin', async () => {
  const body = 'My **announcement**';
  const routes = forumRoutes(true, body);
  await routes.handleForumCreateThread({}, {});
  await routes.handleForumCreatePost({}, {}, 5);
  assert.deepEqual(routes.writes, [body, body]);
  assert.equal(routes.notifications.length, 2);
  assert.deepEqual(routes.mail, []);
});

test('member forum emails render color and emphasis in HTML and keep a clean plain-text part', async () => {
  const body = '{color:amber}**What to include**{/color}\n*[Book](/book/5)* & <example>';
  const routes = forumRoutes(false, body);
  await routes.handleForumCreateThread({}, {});
  await routes.handleForumCreatePost({}, {}, 5);
  assert.equal(routes.mail.length, 2);
  for (const [, text, html] of routes.mail) {
    assert.match(text, /What to include\nBook & <example>$/);
    assert.match(html, /<span style="color:#fbbf24"><strong>What to include<\/strong><\/span>\n<em>Book<\/em> &amp; &lt;example&gt;$/);
    assert.doesNotMatch(html, /\{\/?color|\*\*|<example>/);
  }
});

test('truncating a colored email preview closes its formatting tags', () => {
  const { forumEmailPreview } = require('../server/forum');
  const preview = forumEmailPreview('{color:amber}**' + '&'.repeat(510) + '**{/color}');
  assert.equal(preview.text, '&'.repeat(500) + '…');
  assert.equal(preview.html, '<span style="color:#fbbf24"><strong>' + '&amp;'.repeat(500) + '</strong></span>…');
});
