package main
import ("bufio";"fmt";"os";"regexp";"sort";"strings")
func main() {
	D := os.Args[1]
	names := []string{"go \\w", "go [\\pL\\pN_] (common idiom)", "go [\\pL\\pM\\pN_]"}
	pats := []*regexp.Regexp{regexp.MustCompile(`^\w+$`), regexp.MustCompile(`^[\pL\pN_]+$`), regexp.MustCompile(`^[\pL\pM\pN_]+$`)}
	ents, _ := os.ReadDir(D); fs := []string{}
	for _, e := range ents { fs = append(fs, e.Name()) }
	sort.Strings(fs)
	for _, f := range fs {
		fh, _ := os.Open(D + "/" + f); sc := bufio.NewScanner(fh); ws := []string{}
		for sc.Scan() { ws = append(ws, sc.Text()) }
		fh.Close()
		for i, p := range pats { c := 0; for _, w := range ws { if p.MatchString(w) { c++ } }; fmt.Printf("%s\t%s\t%d\t%d\n", strings.TrimSuffix(f, ".txt"), names[i], c, len(ws)) }
	}
}
