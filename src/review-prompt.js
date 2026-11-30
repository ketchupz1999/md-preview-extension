export function reviewPrompt(path, notes) {
  const comments = notes
    .filter(note => !note.resolved)
    .sort((a, b) => a.start - b.start || a.created - b.created);
  const header = [
    "I've left review comments on `" + path + "`. Please revise the document to address them.",
    "",
    "Edit the file directly. Don't add annotations, comments, or replies — just make the changes.",
    "If you disagree with a comment or need clarification, tell me instead of guessing."
  ].join('\n');
  const entries = comments.map((note, i) =>
    (i + 1) + '. On: "' + note.quote + '"\n' +
    note.text.split(/\r?\n/).map(line => '   > ' + line).join('\n')
  );
  return [header, ...entries].join('\n\n');
}
