use strict; use utf8; use open qw(:std :encoding(UTF-8));
my $d = shift; opendir(my $dh, $d); my @fs = sort grep { !/^\./ } readdir($dh);
for my $f (@fs) { open(my $fh, '<:encoding(UTF-8)', "$d/$f"); my @ws = <$fh>; chomp @ws; my $c = grep { /^\w+$/ } @ws;
  (my $n = $f) =~ s/\.txt$//; print "$n\tperl \\w\t$c\t" . scalar(@ws) . "\n"; }
