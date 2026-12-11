// VoiceMail64 - practice target for lesson 09 (.NET concept + fishing a serial with dnSpyEx).
// The serial depends on the computer name, so everyone gets a different one.
using System;
using System.Drawing;
using System.IO;
using System.Windows.Forms;

namespace VoiceMail64
{
    static class License
    {
        public static string ExpectedSerial()
        {
            string pc = Environment.MachineName.ToUpperInvariant();
            int sum = 0;
            foreach (char c in pc) sum = sum * 31 + c;
            return "VM-" + (sum & 0x7FFFFFFF).ToString("X8") + "-" + pc.Length;
        }

        public static bool IsRegistered()
        {
            return File.Exists("voicemail.key") && File.ReadAllText("voicemail.key").Trim() == ExpectedSerial();
        }
    }

    class MainForm : Form
    {
        TextBox serial = new TextBox { Left = 20, Top = 50, Width = 260, Name = "serial" };
        Label state = new Label { Left = 20, Top = 90, Width = 380, Name = "state" };

        public MainForm()
        {
            Text = "VoiceMail 64";
            ClientSize = new Size(420, 130);
            Controls.Add(new Label { Left = 20, Top = 25, Width = 300, Text = "Enter your serial:" });
            Controls.Add(serial);
            var ok = new Button { Left = 290, Top = 48, Width = 100, Text = "Register", Name = "register" };
            ok.Click += OnRegister;
            Controls.Add(ok);
            UpdateState();
        }

        void UpdateState()
        {
            bool reg = License.IsRegistered();
            state.Text = reg ? "Registered. Thank you!" : "Unregistered: messages are limited to 30 seconds.";
            Controls.Add(state);
        }

        void OnRegister(object sender, EventArgs e)
        {
            if (serial.Text.Trim() == License.ExpectedSerial())
            {
                File.WriteAllText("voicemail.key", serial.Text.Trim());
                MessageBox.Show("Thank you for registering!", "VoiceMail 64");
            }
            else
                MessageBox.Show("Invalid serial for this computer.", "VoiceMail 64");
            UpdateState();
        }

        [STAThread]
        static void Main()
        {
            Application.EnableVisualStyles();
            Application.Run(new MainForm());
        }
    }
}
