import java.nio.file.*; import java.util.*; import java.util.regex.*;
public class Re { public static void main(String[] a) throws Exception {
  String[] names = {"java \\w", "java \\w UNICODE_CHARACTER_CLASS", "java [\\p{L}\\p{N}_] (common idiom)"};
  Pattern[] ps = {Pattern.compile("\\w+"), Pattern.compile("\\w+", Pattern.UNICODE_CHARACTER_CLASS), Pattern.compile("[\\p{L}\\p{N}_]+")};
  String[] fs = new java.io.File(a[0]).list(); Arrays.sort(fs);
  for (String f : fs) { List<String> ws = Files.readAllLines(Paths.get(a[0], f));
    for (int i = 0; i < ps.length; i++) { int c = 0; for (String w : ws) if (ps[i].matcher(w).matches()) c++;
      System.out.println(f.replace(".txt","") + "\t" + names[i] + "\t" + c + "\t" + ws.size()); } } } }
