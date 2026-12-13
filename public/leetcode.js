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

  window.leetcodeHint = function (id) {
    const target = related[id];
    if (target === null) return '<br>Java exercise · No LeetCode link';
    const label = target ? 'Related LeetCode problem · ' + target.replaceAll('-', ' ') : 'Open on LeetCode';
    return '<br><strong>Ctrl + click</strong> · ' + label;
  };

  // Capture before the row, checkbox, redo and delete handlers can change progress.
  document.getElementById('days').addEventListener('click', event => {
    if (!(event.ctrlKey || event.metaKey) || event.button !== 0) return;
    const row = event.target.closest('[data-problem-id]');
    if (!row) return;
    event.preventDefault();
    event.stopPropagation();
    const id = row.dataset.problemId;
    if (!id || related[id] === null) return;
    const slug = aliases[id] || related[id] || id;
    window.open('https://leetcode.com/problems/' + encodeURIComponent(slug) + '/', '_blank', 'noopener,noreferrer');
  }, true);
})();
