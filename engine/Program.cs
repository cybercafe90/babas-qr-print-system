using System.Drawing;
using System.Drawing.Printing;
using System.Globalization;
using System.Windows.Forms;
using PdfiumViewer;

namespace BabaPrintEngine;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        try
        {
            var options = Parse(args);
            if (options.ContainsKey("list-printers"))
            {
                foreach (string name in PrinterSettings.InstalledPrinters) Console.WriteLine(name);
                return 0;
            }
            var file = Required(options, "file");
            var printer = Required(options, "printer");
            var paper = options.GetValueOrDefault("paper", "A4").ToUpperInvariant();
            var color = options.GetValueOrDefault("color", "mono").ToLowerInvariant();
            var duplex = options.GetValueOrDefault("duplex", "none").ToLowerInvariant();
            var copies = ParseBoundedInt(options.GetValueOrDefault("copies", "1"), 1, 20, "copies");
            var pageSpec = options.GetValueOrDefault("pages", "all");
            if (!File.Exists(file)) throw new FileNotFoundException("The print document does not exist.", file);
            if (new FileInfo(file).Length is < 1 or > 20 * 1024 * 1024) throw new InvalidDataException("Document must be between 1 byte and 20 MB.");
            if (color is not ("mono" or "color")) throw new ArgumentException("Color must be mono or color.");
            if (duplex is not ("none" or "automatic" or "manual")) throw new ArgumentException("Duplex must be none, automatic, or manual.");
            if (paper is not ("A4" or "A5" or "A3" or "PHOTO")) throw new ArgumentException("Unsupported paper size.");

            var settings = new PrinterSettings { PrinterName = printer };
            if (!settings.IsValid) throw new InvalidOperationException($"Windows printer '{printer}' is not installed or is unavailable.");
            if (color == "color" && !settings.SupportsColor) throw new InvalidOperationException("The selected printer driver does not report colour capability.");
            if (duplex == "automatic" && !settings.CanDuplex) throw new InvalidOperationException("The selected printer driver does not support automatic duplex.");

            using var source = DocumentSource.Open(file);
            var selectedPages = ParsePageSelection(pageSpec, source.PageIndices.Length);
            var paperSize = ResolvePaper(settings, paper);
            if (duplex == "manual")
            {
                var frontPages = selectedPages.Where((_, index) => index % 2 == 0).ToArray();
                var backPageList = selectedPages.Where((_, index) => index % 2 == 1).Reverse().ToList();
                if (selectedPages.Length > 1 && selectedPages.Length % 2 == 1) backPageList.Insert(0, -1);
                var backPages = backPageList.ToArray();
                PrintPass(settings, source, paperSize, color == "color", copies, Duplex.Simplex, frontPages);
                if (backPages.Length > 0)
                {
                    var answer = MessageBox.Show(
                        "The front sides have been printed. Reload the printed stack according to the printer's paper-feed direction, then select OK to print the reverse sides. Select Cancel to stop.",
                        "BABA'S CYBER CAFE — Manual Duplex", MessageBoxButtons.OKCancel, MessageBoxIcon.Information);
                    if (answer != DialogResult.OK) return 3;
                    PrintPass(settings, source, paperSize, color == "color", copies, Duplex.Simplex, backPages);
                }
            }
            else
            {
                PrintPass(settings, source, paperSize, color == "color", copies,
                    duplex == "automatic" ? Duplex.Vertical : Duplex.Simplex, selectedPages);
            }
            Console.WriteLine("PRINT_SUBMITTED");
            return 0;
        }
        catch (Exception ex)
        {
            Console.Error.WriteLine(ex.Message);
            return 2;
        }
    }

    private static void PrintPass(PrinterSettings printer, DocumentSource source, PaperSize paper,
        bool color, int copies, Duplex duplex, int[] pages)
    {
        if (pages.Length == 0) return;
        using var document = new PrintDocument { DocumentName = "BABA QR Print Job" };
        document.PrinterSettings = printer;
        document.PrinterSettings.Copies = (short)copies;
        document.PrinterSettings.Duplex = duplex;
        document.DefaultPageSettings.PaperSize = paper;
        document.DefaultPageSettings.Color = color;
        document.DefaultPageSettings.Margins = new Margins(20, 20, 20, 20);
        var cursor = 0;
        document.PrintPage += (_, e) =>
        {
            var pageIndex = pages[cursor++];
            if (pageIndex < 0)
            {
                e.Graphics.Clear(Color.White);
            }
            else
            {
                using var rendered = source.Render(pageIndex, 200);
                var bounds = e.MarginBounds;
                var scale = Math.Min((double)bounds.Width / rendered.Width, (double)bounds.Height / rendered.Height);
                var width = (int)Math.Round(rendered.Width * scale);
                var height = (int)Math.Round(rendered.Height * scale);
                var destination = new Rectangle(bounds.Left + (bounds.Width - width) / 2,
                    bounds.Top + (bounds.Height - height) / 2, width, height);
                e.Graphics.DrawImage(rendered, destination);
            }
            e.HasMorePages = cursor < pages.Length;
        };
        document.Print();
    }

    private static PaperSize ResolvePaper(PrinterSettings settings, string requested)
    {
        var target = requested switch
        {
            "A4" => new Size(827, 1169), "A5" => new Size(583, 827),
            "A3" => new Size(1169, 1654), "PHOTO" => new Size(394, 591),
            _ => throw new ArgumentOutOfRangeException(nameof(requested))
        };
        var found = settings.PaperSizes.Cast<PaperSize>()
            .OrderBy(p => Math.Abs(p.Width - target.Width) + Math.Abs(p.Height - target.Height))
            .FirstOrDefault(p => Math.Abs(p.Width - target.Width) + Math.Abs(p.Height - target.Height) <= 30);
        return found ?? throw new InvalidOperationException($"The Windows driver does not expose {requested} paper. Choose a supported paper size in Printer Setup.");
    }

    private static int[] ParsePageSelection(string value, int pageCount)
    {
        if (string.IsNullOrWhiteSpace(value) || value.Equals("all", StringComparison.OrdinalIgnoreCase))
            return Enumerable.Range(0, pageCount).ToArray();
        if (value.Length > 160) throw new ArgumentException("Page selection is too long.");

        var parts = value.Split(',', StringSplitOptions.TrimEntries);
        if (parts.Length > 100) throw new ArgumentException("Use no more than 100 page or range entries.");
        var selected = new List<int>();
        var seen = new HashSet<int>();

        foreach (var part in parts)
        {
            var bounds = part.Split('-', StringSplitOptions.TrimEntries);
            if (bounds.Length is < 1 or > 2 ||
                !int.TryParse(bounds[0], NumberStyles.None, CultureInfo.InvariantCulture, out var start))
                throw new ArgumentException("Use 'all' or page numbers such as 1-3,5.");
            var end = start;
            if (bounds.Length == 2 &&
                !int.TryParse(bounds[1], NumberStyles.None, CultureInfo.InvariantCulture, out end))
                throw new ArgumentException("Use 'all' or page numbers such as 1-3,5.");
            if (start < 1 || end < start || end > pageCount)
                throw new ArgumentException($"Page range '{part}' is outside this document, which has {pageCount} pages.");

            for (var page = start; page <= end; page++)
            {
                if (!seen.Add(page)) throw new ArgumentException("Page ranges must not contain duplicate or overlapping pages.");
                selected.Add(page - 1);
            }
        }

        if (selected.Count == 0) throw new ArgumentException("Select at least one page to print.");
        return selected.ToArray();
    }

    private static Dictionary<string, string> Parse(string[] args)
    {
        var result = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase);
        for (var i = 0; i < args.Length; i++)
        {
            if (!args[i].StartsWith("--", StringComparison.Ordinal)) throw new ArgumentException($"Unexpected argument: {args[i]}");
            var key = args[i][2..];
            if (key == "list-printers") { result[key] = "true"; continue; }
            if (i + 1 >= args.Length || args[i + 1].StartsWith("--", StringComparison.Ordinal))
                throw new ArgumentException($"Missing value for --{key}.");
            result[key] = args[++i];
        }
        return result;
    }

    private static string Required(Dictionary<string, string> values, string key) =>
        values.TryGetValue(key, out var value) && !string.IsNullOrWhiteSpace(value)
            ? value : throw new ArgumentException($"Missing required --{key} argument.");

    private static int ParseBoundedInt(string value, int min, int max, string label)
    {
        if (!int.TryParse(value, NumberStyles.None, CultureInfo.InvariantCulture, out var parsed) || parsed < min || parsed > max)
            throw new ArgumentException($"{label} must be between {min} and {max}.");
        return parsed;
    }
}

internal sealed class DocumentSource : IDisposable
{
    private const long MaxRenderPixels = 20_000_000;
    private readonly PdfDocument? _pdf;
    private readonly string _path;
    private readonly bool _isPdf;
    public int[] PageIndices { get; }

    private DocumentSource(string path, PdfDocument? pdf, bool isPdf)
    {
        _path = path; _pdf = pdf; _isPdf = isPdf;
        var count = pdf?.PageCount ?? 1;
        if (count < 1 || count > 500) throw new InvalidDataException("Documents must contain between 1 and 500 pages.");
        PageIndices = Enumerable.Range(0, count).ToArray();
    }

    public static DocumentSource Open(string path)
    {
        var extension = Path.GetExtension(path).ToLowerInvariant();
        if (extension == ".pdf") return new DocumentSource(path, PdfDocument.Load(path), true);
        if (extension is ".jpg" or ".jpeg" or ".png") return new DocumentSource(path, null, false);
        throw new InvalidDataException("Only PDF, JPG and PNG files can be printed.");
    }

    public Bitmap Render(int pageIndex, int dpi)
    {
        if (_isPdf)
        {
            var size = _pdf!.PageSizes[pageIndex];
            var requestedWidth = Math.Max(100d, size.Width / 72d * dpi);
            var requestedHeight = Math.Max(100d, size.Height / 72d * dpi);
            var requestedPixels = requestedWidth * requestedHeight;
            var scale = requestedPixels > MaxRenderPixels
                ? Math.Sqrt(MaxRenderPixels / requestedPixels)
                : 1d;
            var width = Math.Clamp((int)Math.Floor(requestedWidth * scale), 100, 5000);
            var height = Math.Clamp((int)Math.Floor(requestedHeight * scale), 100, 7000);
            using var rendered = _pdf.Render(pageIndex, width, height, dpi, dpi, PdfRenderFlags.Annotations);
            return new Bitmap(rendered);
        }
        using var image = Image.FromFile(_path, useEmbeddedColorManagement: true);
        if (image.Width < 1 || image.Height < 1 || (long)image.Width * image.Height > MaxRenderPixels)
            throw new InvalidDataException("Image dimensions exceed the safe print limit of 20 megapixels.");
        return new Bitmap(image);
    }

    public void Dispose() => _pdf?.Dispose();
}