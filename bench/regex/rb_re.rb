d = ARGV[0]
pats = { 'ruby \\w' => /\A\w+\z/, 'ruby [[:word:]]' => /\A[[:word:]]+\z/, 'ruby \\p{Word}' => /\A\p{Word}+\z/ }
Dir.children(d).sort.each do |f|
  ws = File.read(File.join(d, f), encoding: 'UTF-8').split("\n")
  pats.each { |n, p| puts [f.sub('.txt', ''), n, ws.count { |w| p.match?(w) }, ws.size].join("\t") }
end
