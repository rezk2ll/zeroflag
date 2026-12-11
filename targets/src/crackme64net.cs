// CrackMe64.NET - practice target for lesson 10 (decompilers, editing IL, a basic anti-anti trick).
// Three tasks: a hardcoded serial, a name/serial pair, and a nag protected by debugger detection.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace CrackMe64Net
{
    class MainForm : Form
    {
        [DllImport("kernel32.dll")] static extern bool IsDebuggerPresent();

        TextBox code = new TextBox { Left = 120, Top = 20, Width = 160, Name = "code" };
        TextBox name = new TextBox { Left = 120, Top = 70, Width = 160, Name = "name" };
        TextBox serial = new TextBox { Left = 120, Top = 100, Width = 160, Name = "serial" };

        public MainForm()
        {
            Text = "CrackMe64.NET by lena151 fans";
            ClientSize = new Size(420, 160);
            Controls.Add(new Label { Left = 20, Top = 23, Width = 100, Text = "Task 1 - code:" });
            Controls.Add(code);
            var b1 = new Button { Left = 290, Top = 18, Width = 100, Text = "Check code", Name = "check1" };
            b1.Click += CheckCode;
            Controls.Add(b1);
            Controls.Add(new Label { Left = 20, Top = 73, Width = 100, Text = "Task 2 - name:" });
            Controls.Add(name);
            Controls.Add(new Label { Left = 20, Top = 103, Width = 100, Text = "serial:" });
            Controls.Add(serial);
            var b2 = new Button { Left = 290, Top = 98, Width = 100, Text = "Check serial", Name = "check2" };
            b2.Click += CheckSerial;
            Controls.Add(b2);
        }

        static string Piece(int i)
        {
            string[] p = { "HARD", "CODED", "IS", "NOT", "SAFE" };
            return p[i];
        }

        void CheckCode(object s, EventArgs e)
        {
            string good = Piece(0) + Piece(1) + "-" + Piece(3) + "-" + Piece(4);
            MessageBox.Show(code.Text == good ? "Task 1 solved!" : "Wrong code.", "CrackMe64.NET");
        }

        static string SerialFor(string n)
        {
            int v = 0;
            foreach (char c in n.ToUpperInvariant()) v += c * 3;
            return (v % 90000 + 10000).ToString();          // always 5 digits
        }

        void CheckSerial(object s, EventArgs e)
        {
            if (name.Text.Length < 4) { MessageBox.Show("Name must be at least 4 characters.", "CrackMe64.NET"); return; }
            if (serial.Text.Length != 5) { MessageBox.Show("Wrong serial.", "CrackMe64.NET"); return; }
            MessageBox.Show(serial.Text == SerialFor(name.Text) ? "Task 2 solved!" : "Wrong serial.", "CrackMe64.NET");
        }

        static bool BeingDebugged()
        {
            return Debugger.IsAttached || IsDebuggerPresent();
        }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            if (BeingDebugged())
            {
                MessageBox.Show("Debugger detected! Bye.", "CrackMe64.NET");
                return;
            }
            // Task 3: remove this nag, permanently, by editing the program.
            MessageBox.Show("Task 3: remove this nag screen!", "CrackMe64.NET - nag");
            Application.Run(new MainForm());
        }
    }
}
