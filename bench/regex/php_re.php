<?php $d = $argv[1]; $fs = scandir($d); sort($fs);
$pats = ['php preg \\w (/u)' => '/^\w+$/u', 'php preg [\\p{L}\\p{N}_] (/u)' => '/^[\p{L}\p{N}_]+$/u'];
foreach ($fs as $f) { if ($f[0] == '.') continue; $ws = explode("\n", rtrim(file_get_contents("$d/$f"), "\n"));
  foreach ($pats as $n => $p) { $c = 0; foreach ($ws as $w) if (preg_match($p, $w)) $c++; echo substr($f, 0, -4), "\t$n\t$c\t", count($ws), "\n"; } }
