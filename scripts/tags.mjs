const extras = [
  [1, 'Pair Sum Sorted', 'Easy', 'Check whether two distinct positions in a sorted array sum to the target.'],
  [1, 'Keep Numbers at Least', 'Easy', 'Keep values at least as large as the minimum in place, preserving order. Return the retained count.'],
  [1, 'Merge Two Sorted Arrays', 'Easy', 'Merge two sorted arrays into a new sorted array, including duplicates.'],
  [1, 'Squares of a Sorted Array', 'Easy', 'Return the squares of the input values in nondecreasing order.'],
  [1, 'Reverse String', 'Easy', 'Reverse a character array in place using constant extra space.'],
  [1, 'Valid Simple Palindrome', 'Easy', 'Check whether a lowercase string reads the same in both directions.'],
  [2, 'Maximum Sum Fixed Window', 'Easy', 'Find the largest sum of k consecutive elements.'],
  [2, 'Count Windows Above Threshold', 'Easy', 'Count length-k windows whose sum strictly exceeds the threshold.'],
  [2, 'Maximum Even Count Fixed Window', 'Easy', 'Find the most even numbers in any length-k window.'],
  [2, 'Maximum Number of Vowels in a Substring of Given Length', 'Medium', 'Find the most vowels in any substring of length k.'],
  [2, 'Find All Anagrams in a String', 'Medium', 'Return every starting index of an anagram of the pattern.'],
  [2, 'Longest Substring with At Most K Distinct Characters', 'Medium', 'Find the length of the longest substring with at most k distinct characters.'],
  [2, 'All Fixed Window Sums', 'Easy', 'Return all sums of k consecutive values in order.'],
  [2, 'Count Subarrays with At Most K Distinct Elements', 'Medium', 'Count contiguous subarrays containing at most k distinct values.'],
  [4, 'Validate Stack Sequences', 'Medium', 'Check whether the push and pop sequences are possible on one initially empty stack.'],
  [4, 'Simplify Path', 'Medium', 'Convert an absolute Unix path to its canonical form.'],
  [4, 'Minimum Remove to Make Valid Parentheses', 'Medium', 'Remove as few parentheses as possible to make the string valid.'],
  [4, 'Remove All Adjacent Duplicates in String II', 'Medium', 'Repeatedly delete groups of k equal adjacent characters until none remain.'],
  [4, 'Asteroid Collision', 'Medium', 'Return the surviving asteroids after all collisions in their original order.'],
  [4, 'Score of Parentheses', 'Medium', 'Score () as one, add adjacent scores and double a score when wrapped in parentheses.'],
  [4, 'Online Stock Span', 'Medium', 'For each price, count consecutive days ending today with prices no higher than today’s price.'],
  [4, 'Next Greater Element II', 'Medium', 'Find the next greater value for each position in a circular array, or -1 if absent.'],
  [4, 'Decode String', 'Medium', 'Expand nested k[text] expressions by repeating the enclosed text k times.'],
  [4, 'Exclusive Time of Functions', 'Medium', 'Compute exclusive execution times from start and end logs of nested calls.'],
  [5, 'Add Two Numbers', 'Medium', 'Add two integers stored as reversed linked lists of digits and return the sum in the same format.'],
  [5, 'Intersection of Two Linked Lists', 'Easy', 'Return the first node shared by two singly linked lists, or null if they do not intersect. Compare node references, not values, and leave both lists unchanged.', false],
  [5, 'Reverse Linked List II', 'Medium', 'LeetCode 92. Reverse the nodes at 1-based positions left through right inclusive and return the resulting head. Keep all other nodes in their original order. The list has 1 <= n <= 500 nodes with values from -500 to 500, and 1 <= left <= right <= n. Follow-up: Can you do it in a single pass?', false],
  [5, 'Swap Nodes in Pairs', 'Medium', 'LeetCode 24. Exchange each consecutive pair of nodes by changing their links, keeping node values intact. Return the new head.', true],
  [5, 'Linked List Cycle II', 'Medium', 'LeetCode 142. Return the node where the cycle starts, or null for an acyclic list. Leave the list unchanged.', true],
  [5, 'Copy List with Random Pointer', 'Medium', 'LeetCode 138. Deep-copy a linked list so that next and random pointers refer only to corresponding copied nodes or null.', true],
];

export function addTags(config) {
  for (const problem of Object.values(config.problems)) problem.tag ??= 'STANDARD';
  for (const [number, title, difficulty, description, done = true] of extras) {
    const id = title.toLowerCase().replaceAll(' ', '-');
    const day = config.days.find(d => d.learning_day === number);
    if (!day) throw new Error('Missing day ' + number);
    if (config.problems[id]) {
      if (config.problems[id].tag !== 'EXTRA' || !day.items.some(i => i.problem_id === id)) {
        throw new Error('Unexpected existing problem ' + id);
      }
      continue;
    }
    config.problems[id] = {
      id, title, description, difficulty, tag: 'EXTRA', first_learning_day: number,
      source_days: [number], neetcode: false,
    };
    day.items.push({
      id: `day${number}-optional-${id}`, problem_id: id, title, raw_title: title,
      difficulty, section: 'optional', done, redo: false, notes: '',
    });
  }
}
