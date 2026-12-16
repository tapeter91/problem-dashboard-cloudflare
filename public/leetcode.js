(() => {
  const aliases = {
    'binary-tree-maximum-width': 'maximum-width-of-binary-tree',
    'lowest-common-ancestor-of-a-bst': 'lowest-common-ancestor-of-a-binary-search-tree',
    'validate-bst': 'validate-binary-search-tree',
    'zigzag-level-order-traversal': 'binary-tree-zigzag-level-order-traversal',
  };
  const related = {
    'pair-sum-sorted': 'two-sum-ii-input-array-is-sorted',
    'keep-numbers-at-least': null,
    'merge-two-sorted-arrays': 'merge-sorted-array',
    'valid-simple-palindrome': 'valid-palindrome',
    'maximum-sum-fixed-window': 'maximum-average-subarray-i',
    'count-windows-above-threshold': null,
    'maximum-even-count-fixed-window': null,
    'all-fixed-window-sums': null,
    'count-subarrays-with-at-most-k-distinct-elements': 'subarrays-with-k-different-integers',
  };

  // NeetCode uses different slugs for some problems in the original catalog.
  const neetAliases = {
    'copy-list-with-random-pointer': 'copy-linked-list-with-random-pointer',
    'alien-dictionary': 'foreign-dictionary',
    'best-time-to-buy-and-sell-stock': 'buy-and-sell-crypto',
    'binary-tree-level-order-traversal': 'level-order-traversal-of-binary-tree',
    'combination-sum': 'combination-target-sum',
    'combination-sum-ii': 'combination-target-sum-ii',
    'contains-duplicate': 'duplicate-integer',
    'diameter-of-binary-tree': 'binary-tree-diameter',
    'find-median-from-data-stream': 'find-median-in-a-data-stream',
    'graph-valid-tree': 'valid-tree',
    'group-anagrams': 'anagram-groups',
    'insert-interval': 'insert-new-interval',
    'invert-binary-tree': 'invert-a-binary-tree',
    'koko-eating-bananas': 'eating-bananas',
    'kth-smallest-element-in-a-bst': 'kth-smallest-integer-in-bst',
    'letter-combinations-of-a-phone-number': 'combinations-of-a-phone-number',
    'linked-list-cycle': 'linked-list-cycle-detection',
    'longest-repeating-character-replacement': 'longest-repeating-substring-with-replacement',
    'longest-substring-without-repeating-characters': 'longest-substring-without-duplicates',
    'lowest-common-ancestor-of-a-bst': 'lowest-common-ancestor-in-binary-search-tree',
    'maximum-depth-of-binary-tree': 'depth-of-binary-tree',
    'meeting-rooms': 'meeting-schedule',
    'meeting-rooms-ii': 'meeting-schedule-ii',
    'merge-k-sorted-lists': 'merge-k-sorted-linked-lists',
    'merge-two-sorted-lists': 'merge-two-sorted-linked-lists',
    'min-stack': 'minimum-stack',
    'minimum-window-substring': 'minimum-window-with-characters',
    'number-of-connected-components-in-an-undirected-graph': 'count-connected-components',
    'number-of-islands': 'count-number-of-islands',
    'permutation-in-string': 'permutation-string',
    'product-of-array-except-self': 'products-of-array-discluding-self',
    'remove-nth-node-from-end-of-list': 'remove-node-from-end-of-linked-list',
    'reorder-list': 'reorder-linked-list',
    'reverse-linked-list': 'reverse-a-linked-list',
    'rotting-oranges': 'rotting-fruit',
    'same-tree': 'same-binary-tree',
    'search-in-rotated-sorted-array': 'find-target-in-rotated-sorted-array',
    'subtree-of-another-tree': 'subtree-of-a-binary-tree',
    'top-k-frequent-elements': 'top-k-elements-in-list',
    'two-sum': 'two-integer-sum',
    'valid-anagram': 'is-anagram',
    'valid-palindrome': 'is-palindrome',
    'valid-parentheses': 'validate-parentheses',
    'validate-binary-search-tree': 'valid-binary-search-tree',
    'validate-bst': 'valid-binary-search-tree',
  };
  // These have question pages even though the imported catalog lacks the 150 badge.
  const additionalQuestions = new Set([
    'middle-of-the-linked-list', 'palindrome-linked-list', 'add-two-numbers',
    'intersection-of-two-linked-lists', 'reverse-linked-list-ii', 'swap-nodes-in-pairs', 'copy-list-with-random-pointer',
  ]);

  window.practiceLinks = function (id, problem) {
    const nc = problem?.neetcode || additionalQuestions.has(id);
    const ncSlug = problem?.neetcode_slug || neetAliases[id] || id;
    const lcSlug = problem?.leetcode_slug || aliases[id] || related[id] || id;
    return {
      neetcode: nc ? 'https://neetcode.io/problems/' + encodeURIComponent(ncSlug) + '/question' : null,
      leetcode: !id || problem?.leetcode_slug === null || related[id] === null ? null :
        'https://leetcode.com/problems/' + encodeURIComponent(lcSlug) + '/',
      related: !!related[id],
    };
  };

  window.neetcodeTag = function (problem) {
    const url = window.practiceLinks(problem?.id, problem).neetcode;
    if (!url) return '';
    return `<span class="neetcode-tag" data-url="${url}" title="Ctrl + click to open NeetCode">NeetCode</span>`;
  };

  window.leetcodeHint = function (id) {
    const target = config.problems[id]?.leetcode_slug === null ? null : related[id];
    if (target === null) return '<br>Java exercise &middot; No LeetCode link';
    const label = target ? 'Related LeetCode problem &middot; ' + target.replaceAll('-', ' ') : 'Open on LeetCode';
    return '<br><strong>Ctrl + click</strong> &middot; ' + label;
  };

  // Capture before the row, checkbox, redo and delete handlers can change progress.
  document.getElementById('days').addEventListener('click', event => {
    if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return;
    const row = event.target.closest('[data-problem-id]');
    if (!row) return;
    event.preventDefault();
    event.stopPropagation();
    const badge = event.target.closest('.neetcode-tag[data-url]');
    if (badge) {
      window.open(badge.dataset.url, '_blank', 'noopener,noreferrer');
      return;
    }
    const id = row.dataset.problemId;
    const url = window.practiceLinks(id, config.problems[id]).leetcode;
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }, true);
})();
