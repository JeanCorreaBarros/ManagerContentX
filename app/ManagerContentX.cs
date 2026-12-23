// App de escritorio: enciende y apaga la oficina. La compila app/instalar.ps1 con el compilador que trae Windows.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: System.Reflection.AssemblyTitle("ManagerContentX")]
[assembly: System.Reflection.AssemblyVersion("1.0.0.0")]

static class Programa {
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr h);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h, int n);

    [STAThread] static void Main() {
        bool primera;
        using (var unica = new Mutex(true, "ManagerContentX-app", out primera)) {
            if (!primera) { // ya esta abierta: se trae al frente
                foreach (var p in Process.GetProcessesByName(Process.GetCurrentProcess().ProcessName))
                    if (p.Id != Process.GetCurrentProcess().Id && p.MainWindowHandle != IntPtr.Zero) { ShowWindow(p.MainWindowHandle, 9); SetForegroundWindow(p.MainWindowHandle); }
                return;
            }
            SetProcessDPIAware();
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            Application.Run(new Ventana());
        }
    }
}

class Ventana : Form {
    static readonly string Raiz = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
    static readonly Color Noche = Color.FromArgb(26, 24, 46), Mar = Color.FromArgb(38, 107, 120), Sol = Color.FromArgb(255, 216, 74), Verde = Color.FromArgb(35, 134, 84), Rojo = Color.FromArgb(200, 53, 75), Tenue = Color.FromArgb(190, 196, 212);
    readonly Label estado = new Label(), detalle = new Label();
    readonly Button interruptor = new Button(), abrir = new Button(), claude = new Button();
    readonly System.Windows.Forms.Timer reloj = new System.Windows.Forms.Timer();
    readonly int puerto = LeerPuerto();
    bool encendida, ocupada, mirando, cerrar;
    int trabajando;

    public Ventana() {
        Text = "ManagerContentX"; Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        AutoScaleDimensions = new SizeF(96, 96); AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(380, 318); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen; BackColor = Noche; ForeColor = Color.White; Font = new Font("Segoe UI", 10);
        var cinta = new Panel { BackColor = Mar, Dock = DockStyle.Top, Height = 62 };
        cinta.Controls.Add(new Label { Text = "ManagerContentX", Font = new Font("Segoe UI", 16, FontStyle.Bold), AutoSize = true, Location = new Point(18, 15) });
        Colocar(estado, 78, 28, new Font("Segoe UI", 13, FontStyle.Bold), Color.White);
        Colocar(detalle, 108, 42, new Font("Segoe UI", 9), Tenue);
        Boton(interruptor, "Encender", 18, 160, 344, 58, Verde, Color.White, 15); interruptor.Click += async (s, e) => { if (encendida) await Apagar(); else await Encender(); };
        Boton(abrir, "Abrir oficina", 18, 232, 166, 40, Sol, Noche, 10); abrir.Click += (s, e) => AbrirOficina();
        Boton(claude, "Conectar Claude", 196, 232, 166, 40, Color.FromArgb(58, 54, 94), Color.White, 10); claude.Click += (s, e) => Lanzar(Path.Combine(Raiz, "CONECTAR-CLAUDE.bat"));
        var pie = new Label(); Colocar(pie, 284, 22, new Font("Segoe UI", 8.5f), Tenue); pie.Text = "Los agentes solo trabajan con la oficina encendida.";
        Controls.Add(cinta); AcceptButton = interruptor;
        reloj.Interval = 2500; reloj.Tick += async (s, e) => { if (!ocupada) await Mirar(); };
        Shown += async (s, e) => { Pintar("Comprobando…", ""); await Mirar(); reloj.Start(); };
        FormClosing += AlCerrar;
    }
    void Colocar(Label l, int y, int alto, Font f, Color c) { l.SetBounds(18, y, 344, alto); l.Font = f; l.ForeColor = c; l.TextAlign = ContentAlignment.MiddleCenter; Controls.Add(l); }
    void Boton(Button b, string t, int x, int y, int w, int h, Color fondo, Color tinta, float tam) {
        b.Text = t; b.SetBounds(x, y, w, h); b.FlatStyle = FlatStyle.Flat; b.FlatAppearance.BorderSize = 0; b.BackColor = fondo; b.ForeColor = tinta; b.Font = new Font("Segoe UI", tam, FontStyle.Bold); b.Cursor = Cursors.Hand; Controls.Add(b);
    }
    static int LeerPuerto() {
        try { var m = Regex.Match(File.ReadAllText(Path.Combine(Raiz, ".env")), @"^\s*PUERTO\s*=\s*(\d+)", RegexOptions.Multiline); if (m.Success) return int.Parse(m.Groups[1].Value); } catch (IOException) { }
        return 4317;
    }
    string Pedir(string metodo, string ruta) {
        var r = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + puerto + ruta);
        r.Method = metodo; r.Timeout = 4000; r.Proxy = null; r.KeepAlive = false; r.Headers["X-Oficina"] = "1";
        if (metodo == "POST") { r.ContentType = "application/json"; using (var s = r.GetRequestStream()) s.Write(new byte[] { 123, 125 }, 0, 2); }
        using (var x = r.GetResponse()) using (var l = new StreamReader(x.GetResponseStream(), Encoding.UTF8)) return l.ReadToEnd();
    }
    async Task<string> Preguntar() { return await Task.Run(() => { try { var t = Pedir("GET", "/api/app"); return t.Contains("\"ManagerContentX\"") ? t : null; } catch (Exception) { return null; } }); }

    async Task Mirar() {
        if (mirando) return; mirando = true;
        try {
            var t = await Preguntar(); if (ocupada) return;
            encendida = t != null;
            var m = Regex.Match(t ?? "", "\"trabajando\":(\\d+)"); trabajando = m.Success ? int.Parse(m.Groups[1].Value) : 0;
            if (encendida) Pintar(t.Contains("\"demo\":true") ? "Encendida (demo)" : "Encendida", trabajando > 0 ? "El equipo está trabajando. No apagues el PC." : "Todo listo. El equipo espera tus encargos.");
            else Pintar("Apagada", "Pulsa Encender para que el equipo empiece.");
        } finally { mirando = false; }
    }
    void Pintar(string e, string d) {
        estado.Text = e; detalle.Text = d; estado.ForeColor = encendida ? Color.FromArgb(95, 224, 160) : Color.White;
        interruptor.Text = encendida ? "Apagar" : "Encender"; interruptor.BackColor = ocupada ? Color.FromArgb(90, 90, 110) : encendida ? Rojo : Verde; interruptor.Enabled = !ocupada;
        abrir.Enabled = encendida && !ocupada; abrir.BackColor = abrir.Enabled ? Sol : Color.FromArgb(90, 90, 110);
    }
    void Aviso(string t) { MessageBox.Show(this, t, "ManagerContentX", MessageBoxButtons.OK, MessageBoxIcon.Information); }

    async Task Encender() {
        if (!File.Exists(Path.Combine(Raiz, "servidor", "index.js"))) { Aviso("Esta app tiene que estar dentro de la carpeta ManagerContentX. Abre INSTALAR.bat desde allí."); return; }
        if (!Directory.Exists(Path.Combine(Raiz, "node_modules"))) { Aviso("Falta terminar la instalación. Abre INSTALAR.bat."); return; }
        ocupada = true; Pintar("Encendiendo…", "Tarda unos segundos.");
        bool lista = false;
        try {
            Directory.CreateDirectory(Path.Combine(Raiz, "datos"));
            var env = Path.Combine(Raiz, ".env"); if (!File.Exists(env)) File.Copy(Path.Combine(Raiz, ".env.example"), env);
            // El registro va a un archivo: la oficina sigue funcionando aunque se cierre esta ventana.
            var p = Process.Start(new ProcessStartInfo("cmd.exe", "/d /c node servidor\\index.js > datos\\app.log 2>&1") { WorkingDirectory = Raiz, UseShellExecute = false, CreateNoWindow = true });
            for (int i = 0; i < 40 && !lista; i++) { await Task.Delay(500); lista = await Preguntar() != null; if (!lista && p.HasExited) break; }
        } catch (Exception e) { Aviso("No se pudo encender: " + e.Message); }
        ocupada = false; await Mirar();
        if (lista) AbrirOficina();
        else { string log = ""; try { log = File.ReadAllText(Path.Combine(Raiz, "datos", "app.log"), Encoding.UTF8).Trim(); } catch (IOException) { } Aviso("La oficina no arrancó.\n\n" + (log.Length > 600 ? log.Substring(log.Length - 600) : log)); }
    }
    async Task<bool> Apagar() {
        await Mirar();
        if (!encendida) return true;
        if (trabajando > 0 && MessageBox.Show(this, "El equipo está trabajando. Si apagas, el video se queda en pausa y podrás continuarlo después.\n\n¿Apagar de todos modos?", "ManagerContentX", MessageBoxButtons.YesNo, MessageBoxIcon.Warning) != DialogResult.Yes) return false;
        ocupada = true; Pintar("Apagando…", "Guardando el trabajo.");
        string mal = await Task.Run(() => {
            try { Pedir("POST", "/api/apagar"); return null; }
            catch (WebException e) { if (e.Response == null) return e.Message; using (var l = new StreamReader(e.Response.GetResponseStream(), Encoding.UTF8)) { var m = Regex.Match(l.ReadToEnd(), "\"error\":\"([^\"]*)\""); return m.Success ? m.Groups[1].Value : e.Message; } }
        });
        for (int i = 0; i < 20 && mal == null; i++) { await Task.Delay(400); if (await Preguntar() == null) break; }
        ocupada = false; await Mirar();
        if (mal != null) Aviso("No se apagó: " + mal);
        return !encendida;
    }
    void AbrirOficina() {
        string url = "http://localhost:" + puerto + "/";
        foreach (var n in new[] { "chrome.exe", "msedge.exe" }) {
            var ruta = (Registry.GetValue(@"HKEY_CURRENT_USER\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + n, "", null) ?? Registry.GetValue(@"HKEY_LOCAL_MACHINE\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths\" + n, "", null)) as string;
            if (ruta != null && File.Exists(ruta)) { Process.Start(new ProcessStartInfo(ruta, "--app=" + url) { UseShellExecute = false }); return; }
        }
        Lanzar(url);
    }
    void Lanzar(string que) { try { Process.Start(new ProcessStartInfo(que) { UseShellExecute = true }); } catch (Exception e) { Aviso(e.Message); } }

    async void AlCerrar(object s, FormClosingEventArgs e) {
        if (cerrar || e.CloseReason != CloseReason.UserClosing) return;
        if (ocupada) { e.Cancel = true; return; }
        if (!encendida) return;
        e.Cancel = true;
        var r = MessageBox.Show(this, "¿Apagar también la oficina?\n\nSí: se apaga todo.\nNo: se cierra esta ventana y el equipo sigue trabajando.", "ManagerContentX", MessageBoxButtons.YesNoCancel, MessageBoxIcon.Question);
        if (r == DialogResult.Cancel || (r == DialogResult.Yes && !await Apagar())) return;
        cerrar = true; BeginInvoke((Action)Close);
    }
}
